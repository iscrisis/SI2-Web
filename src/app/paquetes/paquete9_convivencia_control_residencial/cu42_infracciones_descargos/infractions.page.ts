import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { apiErrorMessage } from '../../../core/api-error';
import { IconComponent } from '../../../shared/ui/icon.component';
import { CaseDetailComponent } from './case-detail.component';
import { CaseFormComponent } from './case-form.component';
import { InfractionsApi } from './infractions.api';
import { CaseDetail, CaseStatus, CaseSummary, InfractionOptions, STATUS_ICON } from './infractions.models';

@Component({
  selector: 'taji-cu42-infractions',
  imports: [IconComponent, CaseFormComponent, CaseDetailComponent],
  templateUrl: './infractions.page.html',
  styleUrl: './infractions.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closeOverlays()' },
})
export class InfractionsPage implements OnInit {
  private readonly api = inject(InfractionsApi);
  private searchTimer?: ReturnType<typeof setTimeout>;

  readonly statusIcon = STATUS_ICON;
  readonly options = signal<InfractionOptions | null>(null);
  readonly error = signal<string | null>(null);
  readonly notice = signal<{ type: 'ok' | 'error'; text: string } | null>(null);
  readonly cases = signal<CaseSummary[] | null>(null);
  readonly counts = signal<Record<string, number>>({});
  readonly loading = signal(false);
  readonly status = signal<CaseStatus | ''>('');
  readonly search = signal('');
  readonly mine = signal(false);
  readonly formOpen = signal(false);
  readonly selectedId = signal<number | null>(null);

  readonly perms = computed(() => this.options()?.permissions);
  readonly total = computed(() => Object.values(this.counts()).reduce((sum, n) => sum + n, 0));
  readonly open = computed(() => {
    const c = this.counts();
    return (c['REPORTED'] ?? 0) + (c['VERIFIED'] ?? 0) + (c['NOTIFIED'] ?? 0) + (c['IN_REVIEW'] ?? 0);
  });

  ngOnInit(): void {
    void this.boot();
  }

  async boot(): Promise<void> {
    this.error.set(null);
    try {
      this.options.set(await firstValueFrom(this.api.options()));
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'No se pudo cargar el módulo de infracciones.'));
      return;
    }
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const page = await firstValueFrom(this.api.list({ status: this.status(), search: this.search(), mine: this.mine() }));
      this.cases.set(page.results);
      this.counts.set(page.counts);
    } catch (error) {
      this.cases.set([]);
      this.notice.set({ type: 'error', text: apiErrorMessage(error, 'No se pudieron cargar los expedientes.') });
    } finally {
      this.loading.set(false);
    }
  }

  setStatus(status: CaseStatus | ''): void {
    this.status.set(this.status() === status ? '' : status);
    void this.load();
  }

  onSearch(value: string): void {
    this.search.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.load(), 300);
  }

  toggleMine(): void {
    this.mine.update((v) => !v);
    void this.load();
  }

  onCreated(created: CaseDetail): void {
    this.formOpen.set(false);
    this.notice.set({ type: 'ok', text: `Expediente ${created.code} registrado como posible infracción.` });
    void this.load();
    this.selectedId.set(created.id);
  }

  onChanged(message: string): void {
    this.notice.set({ type: 'ok', text: message });
    void this.load();
  }

  closeOverlays(): void {
    this.formOpen.set(false);
    this.selectedId.set(null);
  }

  date(value: string | null): string {
    if (!value) return '—';
    return new Intl.DateTimeFormat('es-BO', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value));
  }

  overdue(item: CaseSummary): boolean {
    return item.status === 'NOTIFIED' && !!item.defense_deadline && new Date(item.defense_deadline) < new Date();
  }
}
