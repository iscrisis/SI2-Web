import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { apiErrorMessage } from '../../../core/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { IconComponent } from '../../../shared/ui/icon.component';
import { OccupancyApi } from './occupancy.api';
import { DrillDetail, DrillSummary, OccupancyStatus, PersonKind, RollCallEntry } from './occupancy.models';

type Tab = 'present' | 'drill' | 'history';
type StatusFilter = 'all' | 'pending' | 'confirmed';

const LEVEL_ICON: Record<string, string> = {
  unconfigured: 'filter', normal: 'check-circle', warning: 'bell', full: 'alert-triangle', exceeded: 'alert-triangle',
};
const RING = 2 * Math.PI * 52;

@Component({
  selector: 'taji-cu39-occupancy',
  imports: [IconComponent, NgTemplateOutlet],
  templateUrl: './occupancy.page.html',
  styleUrl: './occupancy.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closeHistory()' },
})
export class OccupancyPage implements OnInit {
  private readonly api = inject(OccupancyApi);
  private readonly auth = inject(AuthService);

  readonly kinds: { key: PersonKind; label: string }[] = [
    { key: 'RESIDENT', label: 'Residentes' },
    { key: 'VISITOR', label: 'Visitantes' },
    { key: 'STAFF', label: 'Personal' },
    { key: 'OTHER', label: 'Otros' },
  ];

  readonly status = signal<OccupancyStatus | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<{ type: 'success' | 'error'; text: string } | null>(null);
  readonly tab = signal<Tab>('present');

  readonly capacityInput = signal('');
  readonly savingCapacity = signal(false);

  readonly activeDrill = signal<DrillDetail | null>(null);
  readonly drillNotes = signal('');
  readonly confirmingStart = signal(false);
  readonly confirmingFinish = signal(false);
  readonly busy = signal(false);
  readonly confirmingEntry = signal<number | null>(null);
  readonly search = signal('');
  readonly statusFilter = signal<StatusFilter>('all');
  readonly kindFilter = signal<PersonKind | ''>('');
  readonly presentSearch = signal('');

  readonly history = signal<DrillSummary[] | null>(null);
  readonly historyError = signal<string | null>(null);
  readonly historyDetail = signal<DrillDetail | null>(null);
  readonly historyLoading = signal(false);

  readonly canConfigure = computed(() => {
    const user = this.auth.user();
    return !!user && (user.is_superuser || (user.role?.permissions ?? []).includes('manage_settings'));
  });

  readonly ringOffset = computed(() => {
    const percentage = Math.min(this.status()?.percentage ?? 0, 100);
    return RING * (1 - percentage / 100);
  });
  readonly ringLength = RING;

  readonly incompleteTotal = computed(() => {
    const incomplete = this.status()?.incomplete;
    return incomplete ? incomplete.stale_entries + incomplete.unidentified + incomplete.not_approved : 0;
  });

  readonly filteredPresent = computed(() => {
    const term = this.presentSearch().trim().toLowerCase();
    const people = this.status()?.present ?? [];
    return term ? people.filter((p) => `${p.display_name} ${p.unit_code}`.toLowerCase().includes(term)) : people;
  });

  readonly filteredEntries = computed(() => this.filterEntries(this.activeDrill()?.entries ?? []));
  readonly filteredHistoryEntries = computed(() => this.filterEntries(this.historyDetail()?.entries ?? []));

  readonly progress = computed(() => {
    const counts = this.activeDrill()?.counts;
    return counts?.total ? Math.round((counts.confirmed * 100) / counts.total) : 0;
  });

  ngOnInit(): void {
    void this.refresh();
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const status = await firstValueFrom(this.api.occupancy());
      this.status.set(status);
      this.capacityInput.set(status.capacity ? String(status.capacity) : '');
      if (status.active_drill) {
        this.activeDrill.set(await firstValueFrom(this.api.drill(status.active_drill.id)));
      } else {
        this.activeDrill.set(null);
      }
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'No se pudo cargar el estado del aforo.'));
    } finally {
      this.loading.set(false);
    }
  }

  setTab(tab: Tab): void {
    this.tab.set(tab);
    if (tab === 'history' && this.history() === null) void this.loadHistory();
  }

  async saveCapacity(): Promise<void> {
    const value = Number(this.capacityInput());
    if (!Number.isInteger(value) || value < 1) {
      this.notice.set({ type: 'error', text: 'Ingresa un aforo máximo entero mayor que cero.' });
      return;
    }
    this.savingCapacity.set(true);
    try {
      this.status.set(await firstValueFrom(this.api.setCapacity(value)));
      this.notice.set({ type: 'success', text: `Aforo máximo actualizado a ${value} personas.` });
    } catch (error) {
      this.notice.set({ type: 'error', text: apiErrorMessage(error, 'No se pudo guardar el aforo.') });
    } finally {
      this.savingCapacity.set(false);
    }
  }

  async startDrill(): Promise<void> {
    this.busy.set(true);
    try {
      const drill = await firstValueFrom(this.api.startDrill(this.drillNotes().trim()));
      this.activeDrill.set(drill);
      this.drillNotes.set('');
      this.confirmingStart.set(false);
      this.history.set(null);
      this.tab.set('drill');
      this.notice.set({ type: 'success', text: `Simulacro iniciado con ${drill.counts.total} persona(s) en la lista.` });
      await this.refreshStatusOnly();
    } catch (error) {
      this.notice.set({ type: 'error', text: apiErrorMessage(error, 'No se pudo iniciar el simulacro.') });
    } finally {
      this.busy.set(false);
    }
  }

  async confirm(entry: RollCallEntry): Promise<void> {
    const drill = this.activeDrill();
    if (!drill || entry.confirmed) return;
    this.confirmingEntry.set(entry.id);
    try {
      const updated = await firstValueFrom(this.api.confirm(drill.id, entry.id));
      this.activeDrill.update((current) => {
        if (!current) return current;
        const entries = current.entries.map((item) => (item.id === updated.id ? updated : item));
        const confirmed = entries.filter((item) => item.confirmed).length;
        return { ...current, entries, counts: { total: entries.length, confirmed, pending: entries.length - confirmed } };
      });
    } catch (error) {
      this.notice.set({ type: 'error', text: apiErrorMessage(error, 'No se pudo confirmar la evacuación.') });
      await this.reloadDrill(drill.id);
    } finally {
      this.confirmingEntry.set(null);
    }
  }

  async finishDrill(): Promise<void> {
    const drill = this.activeDrill();
    if (!drill) return;
    this.busy.set(true);
    try {
      const finished = await firstValueFrom(this.api.finish(drill.id));
      this.activeDrill.set(null);
      this.confirmingFinish.set(false);
      this.history.set(null);
      this.notice.set({
        type: 'success',
        text: `Simulacro finalizado: ${finished.counts.confirmed} confirmadas y ${finished.counts.pending} pendientes.`,
      });
      await this.refreshStatusOnly();
      this.setTab('history');
    } catch (error) {
      this.notice.set({ type: 'error', text: apiErrorMessage(error, 'No se pudo finalizar el simulacro.') });
    } finally {
      this.busy.set(false);
    }
  }

  async loadHistory(): Promise<void> {
    this.historyError.set(null);
    try {
      this.history.set((await firstValueFrom(this.api.drills())).results);
    } catch (error) {
      this.historyError.set(apiErrorMessage(error, 'No se pudo cargar el historial.'));
    }
  }

  async openHistory(drill: DrillSummary): Promise<void> {
    this.historyLoading.set(true);
    this.search.set('');
    this.statusFilter.set('all');
    this.kindFilter.set('');
    try {
      this.historyDetail.set(await firstValueFrom(this.api.drill(drill.id)));
    } catch (error) {
      this.notice.set({ type: 'error', text: apiErrorMessage(error, 'No se pudo cargar el simulacro.') });
    } finally {
      this.historyLoading.set(false);
    }
  }

  closeHistory(): void {
    this.historyDetail.set(null);
  }

  levelIcon(level: string): string {
    return LEVEL_ICON[level] ?? 'bell';
  }

  kindCount(kind: PersonKind): number {
    return this.status()?.by_kind[kind] ?? 0;
  }

  dateTime(value: string | null): string {
    if (!value) return '—';
    return new Intl.DateTimeFormat('es-BO', {
      timeZone: this.status()?.condominium.timezone ?? 'America/La_Paz',
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(new Date(value));
  }

  percentOf(counts: { confirmed: number; total: number }): number {
    return counts.total ? Math.round((counts.confirmed * 100) / counts.total) : 0;
  }

  private filterEntries(entries: RollCallEntry[]): RollCallEntry[] {
    const term = this.search().trim().toLowerCase();
    const status = this.statusFilter();
    const kind = this.kindFilter();
    return entries.filter((entry) =>
      (status === 'all' || (status === 'confirmed') === entry.confirmed)
      && (!kind || entry.kind === kind)
      && (!term || `${entry.display_name} ${entry.unit_code}`.toLowerCase().includes(term)));
  }

  private async refreshStatusOnly(): Promise<void> {
    try {
      this.status.set(await firstValueFrom(this.api.occupancy()));
    } catch {
      // El panel principal conserva los datos anteriores; el aviso ya informó la acción.
    }
  }

  private async reloadDrill(id: number): Promise<void> {
    try {
      const drill = await firstValueFrom(this.api.drill(id));
      this.activeDrill.set(drill.status === 'ACTIVE' ? drill : null);
    } catch {
      this.activeDrill.set(null);
    }
  }
}
