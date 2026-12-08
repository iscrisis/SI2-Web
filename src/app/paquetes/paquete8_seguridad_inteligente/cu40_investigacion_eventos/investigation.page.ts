import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { apiErrorMessage } from '../../../core/api-error';
import { IconComponent } from '../../../shared/ui/icon.component';
import { InvestigationApi } from './investigation.api';
import {
  EventCategory,
  EventResult,
  FindingLevel,
  InvestigationEvent,
  InvestigationEventDetail,
  InvestigationFilters,
  InvestigationOptions,
  InvestigationResult,
} from './investigation.models';

export const CATEGORY_META: Record<EventCategory, { label: string; icon: string }> = {
  access: { label: 'Accesos y QR', icon: 'door-open' },
  visit: { label: 'Visitas', icon: 'user-check' },
  incident: { label: 'Incidencias', icon: 'alert-triangle' },
  security_log: { label: 'Novedades de seguridad', icon: 'file-text' },
  biometric: { label: 'Verificación facial', icon: 'scan-face' },
  audit: { label: 'Auditoría', icon: 'shield-check' },
  camera: { label: 'Cámara', icon: 'eye' },
};

const NEGATIVE_RESULTS: EventResult[] = ['denied', 'failed'];
const DAY_MS = 86_400_000;

interface TimelineDay {
  key: string;
  label: string;
  events: InvestigationEvent[];
}

interface DetailState {
  event: InvestigationEvent;
  loading: boolean;
  data: InvestigationEventDetail | null;
  error: string | null;
}

@Component({
  selector: 'taji-cu40-investigation',
  imports: [IconComponent],
  templateUrl: './investigation.page.html',
  styleUrl: './investigation.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Escape cierra el detalle desde cualquier punto de la página.
  host: { '(document:keydown.escape)': 'closeDetail()' },
})
export class InvestigationPage implements OnInit {
  private readonly api = inject(InvestigationApi);
  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  readonly categories = Object.entries(CATEGORY_META).map(([key, meta]) => ({ key: key as EventCategory, ...meta }));

  readonly options = signal<InvestigationOptions | null>(null);
  readonly optionsError = signal<string | null>(null);
  readonly filters = signal<InvestigationFilters>({ date_from: '', date_to: '', person: null, unit: null });
  readonly filterError = signal<string | null>(null);
  readonly result = signal<InvestigationResult | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly hiddenCategories = signal<Set<EventCategory>>(new Set());
  readonly highlighted = signal<string | null>(null);
  readonly detail = signal<DetailState | null>(null);

  readonly timezone = computed(() => this.result()?.condominium.timezone ?? this.options()?.condominium.timezone ?? 'America/La_Paz');

  readonly kpis = computed(() => {
    const result = this.result();
    if (!result) return null;
    const negatives = result.events.filter((event) => NEGATIVE_RESULTS.includes(event.result)).length;
    const levels = result.summary.findings_by_level;
    return {
      total: result.summary.total_events,
      negatives,
      findings: result.findings.length,
      high: levels.high,
      medium: levels.medium,
      sources: result.summary.by_source.filter((row) => row.count > 0).length,
      sourcesTotal: result.summary.by_source.length,
    };
  });

  readonly categoryCounts = computed(() => {
    const counts = new Map<EventCategory, number>();
    for (const event of this.result()?.events ?? []) counts.set(event.category, (counts.get(event.category) ?? 0) + 1);
    return counts;
  });

  readonly visibleEvents = computed(() => {
    const hidden = this.hiddenCategories();
    return (this.result()?.events ?? []).filter((event) => !hidden.has(event.category));
  });

  readonly timeline = computed<TimelineDay[]>(() => {
    const zone = this.timezone();
    const keyFormat = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
    const labelFormat = new Intl.DateTimeFormat('es-BO', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const days = new Map<string, TimelineDay>();
    for (const event of this.visibleEvents()) {
      const date = new Date(event.occurred_at);
      const key = keyFormat.format(date);
      if (!days.has(key)) days.set(key, { key, label: labelFormat.format(date), events: [] });
      days.get(key)!.events.push(event);
    }
    return [...days.values()];
  });

  readonly maxSourceCount = computed(() =>
    Math.max(1, ...(this.result()?.summary.by_source ?? []).map((row) => row.count)),
  );

  readonly hasActiveFilters = computed(() => {
    const filters = this.filters();
    const defaults = this.options()?.defaults;
    return Boolean(filters.person || filters.unit
      || (defaults && (filters.date_from !== defaults.date_from || filters.date_to !== defaults.date_to)));
  });

  ngOnInit(): void {
    void this.loadOptions();
  }

  async loadOptions(): Promise<void> {
    this.optionsError.set(null);
    try {
      const options = await firstValueFrom(this.api.options());
      this.options.set(options);
      this.filters.set({ ...options.defaults, person: null, unit: null });
      await this.run();
    } catch (error) {
      this.optionsError.set(apiErrorMessage(error, 'No se pudieron cargar los filtros de la investigación.'));
    }
  }

  setFilter<K extends keyof InvestigationFilters>(key: K, value: string): void {
    const parsed = key === 'person' || key === 'unit' ? (value ? Number(value) : null) : value;
    this.filters.update((current) => ({ ...current, [key]: parsed }));
    this.filterError.set(null);
  }

  /** Validación local equivalente a la del backend, para responder sin esperar. */
  validate(filters: InvestigationFilters): string | null {
    if (filters.date_from && filters.date_to && filters.date_from > filters.date_to) {
      return 'La fecha final debe ser igual o posterior a la inicial.';
    }
    const max = this.options()?.limits.max_range_days ?? 92;
    if (filters.date_from && filters.date_to) {
      const days = Math.round((Date.parse(filters.date_to) - Date.parse(filters.date_from)) / DAY_MS) + 1;
      if (days > max) return `El rango máximo de una investigación es de ${max} días.`;
    }
    return null;
  }

  async run(): Promise<void> {
    const filters = this.filters();
    const invalid = this.validate(filters);
    if (invalid) {
      this.filterError.set(invalid);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.highlighted.set(null);
    try {
      this.result.set(await firstValueFrom(this.api.investigate(filters)));
    } catch (error) {
      this.result.set(null);
      this.error.set(apiErrorMessage(error, 'No se pudo completar la investigación. Intenta nuevamente.'));
    } finally {
      this.loading.set(false);
    }
  }

  async clear(): Promise<void> {
    const defaults = this.options()?.defaults ?? { date_from: '', date_to: '' };
    this.filters.set({ ...defaults, person: null, unit: null });
    this.filterError.set(null);
    this.hiddenCategories.set(new Set());
    await this.run();
  }

  toggleCategory(category: EventCategory): void {
    this.hiddenCategories.update((current) => {
      const next = new Set(current);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  }

  isHidden(category: EventCategory): boolean {
    return this.hiddenCategories().has(category);
  }

  /** Lleva a la evidencia de un hallazgo dentro de la línea de tiempo. */
  focusEvidence(eventId: string): void {
    const event = this.result()?.events.find((item) => item.id === eventId);
    if (!event) return;
    if (this.isHidden(event.category)) this.toggleCategory(event.category);
    this.highlighted.set(eventId);
    setTimeout(() => document.getElementById(this.domId(eventId))?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }

  async openDetail(event: InvestigationEvent): Promise<void> {
    this.highlighted.set(event.id);
    this.detail.set({ event, loading: true, data: null, error: null });
    setTimeout(() => this.closeButton()?.nativeElement.focus());
    try {
      const data = await firstValueFrom(this.api.eventDetail(event.source, event.reference.id));
      if (this.detail()?.event.id === event.id) this.detail.set({ event, loading: false, data, error: null });
    } catch (error) {
      if (this.detail()?.event.id === event.id) {
        this.detail.set({ event, loading: false, data: null, error: apiErrorMessage(error, 'No se pudo cargar el detalle.') });
      }
    }
  }

  closeDetail(): void {
    this.detail.set(null);
  }

  categoryMeta(category: EventCategory) {
    return CATEGORY_META[category];
  }

  levelIcon(level: FindingLevel): string {
    return level === 'high' ? 'alert-triangle' : level === 'medium' ? 'bell' : 'check-circle';
  }

  time(value: string): string {
    return new Intl.DateTimeFormat('es-BO', { timeZone: this.timezone(), hour: '2-digit', minute: '2-digit' }).format(new Date(value));
  }

  dateTime(value: string): string {
    return new Intl.DateTimeFormat('es-BO', {
      timeZone: this.timezone(), day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(new Date(value));
  }

  displayValue(value: string | number | boolean | null): string {
    if (value === null || value === '') return '—';
    if (typeof value === 'boolean') return value ? 'Sí' : 'No';
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) return this.dateTime(value);
    return String(value);
  }

  barWidth(count: number): number {
    return Math.round((count / this.maxSourceCount()) * 100);
  }

  domId(eventId: string): string {
    return 'cu40-event-' + eventId.replace(/[^a-zA-Z0-9_-]/g, '-');
  }
}
