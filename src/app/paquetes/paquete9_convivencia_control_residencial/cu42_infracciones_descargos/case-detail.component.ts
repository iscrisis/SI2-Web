import { ChangeDetectionStrategy, Component, OnChanges, computed, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { apiErrorMessage } from '../../../core/api-error';
import { IconComponent } from '../../../shared/ui/icon.component';
import { EvidencePickerComponent } from './evidence-picker.component';
import { InfractionsApi } from './infractions.api';
import { CaseAction, CaseDetail, Evidence, InfractionOptions, Outcome, STATUS_FLOW, STATUS_ICON } from './infractions.models';

type Panel = Exclude<CaseAction, 'start_review'> | null;

export const ACTION_META: Record<CaseAction, { label: string; icon: string; tone: 'primary' | 'secondary' | 'danger' }> = {
  verify: { label: 'Verificar', icon: 'check', tone: 'primary' },
  request_info: { label: 'Solicitar información', icon: 'alert-triangle', tone: 'secondary' },
  notify: { label: 'Notificar al residente', icon: 'bell', tone: 'primary' },
  start_review: { label: 'Pasar a revisión', icon: 'eye', tone: 'primary' },
  defend: { label: 'Presentar descargo', icon: 'file-text', tone: 'primary' },
  resolve: { label: 'Resolver', icon: 'landmark', tone: 'primary' },
  archive: { label: 'Archivar', icon: 'inbox', tone: 'danger' },
  add_evidence: { label: 'Adjuntar evidencia', icon: 'upload', tone: 'secondary' },
  edit: { label: 'Completar datos', icon: 'edit-2', tone: 'secondary' },
};

/** Expediente: estado, hechos, evidencias, descargos, decisión y cronología, con las acciones que el rol permite. */
@Component({
  selector: 'taji-cu42-case-detail',
  imports: [IconComponent, EvidencePickerComponent],
  templateUrl: './case-detail.component.html',
  styleUrl: './case-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CaseDetailComponent implements OnChanges {
  private readonly api = inject(InfractionsApi);

  readonly caseId = input.required<number>();
  readonly options = input.required<InfractionOptions>();
  readonly closed = output<void>();
  readonly changed = output<string>();

  readonly flow = STATUS_FLOW;
  readonly statusIcon = STATUS_ICON;
  readonly actionMeta = ACTION_META;
  readonly detail = signal<CaseDetail | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly panel = signal<Panel>(null);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly showRules = signal(false);

  // Campos de los formularios de acción.
  readonly text = signal('');
  readonly secondary = signal('');
  readonly residentId = signal<number | null>(null);
  readonly withoutEvidence = signal(false);
  readonly deadline = signal('');
  readonly outcome = signal<Outcome | ''>('');
  readonly files = signal<File[]>([]);

  readonly actions = computed(() => this.detail()?.allowed_actions ?? []);
  readonly stepIndex = computed(() => {
    const status = this.detail()?.status;
    return status ? STATUS_FLOW.indexOf(status) : -1;
  });
  readonly unitResidents = computed(() => {
    const unit = this.detail()?.unit.id;
    return this.options().residents.filter((r) => unit !== undefined && r.unit_ids.includes(unit));
  });
  readonly reportEvidences = computed(() => (this.detail()?.evidences ?? []).filter((e) => e.kind === 'REPORT'));

  ngOnChanges(): void {
    this.panel.set(null);
    void this.load();
  }

  async load(): Promise<void> {
    this.loadError.set(null);
    try {
      this.detail.set(await firstValueFrom(this.api.get(this.caseId())));
    } catch (error) {
      this.loadError.set(apiErrorMessage(error, 'No se pudo cargar el expediente.'));
    }
  }

  open(action: CaseAction): void {
    if (action === 'start_review') {
      void this.run(() => firstValueFrom(this.api.act(this.caseId(), 'start-review')), 'El expediente pasó a revisión.');
      return;
    }
    const current = this.detail();
    this.error.set(null);
    this.files.set([]);
    this.outcome.set('');
    this.withoutEvidence.set(false);
    this.deadline.set('');
    this.residentId.set(current?.resident?.id ?? null);
    this.text.set(action === 'edit' ? current?.reason ?? '' : '');
    this.secondary.set(action === 'edit' ? current?.description ?? '' : '');
    this.panel.set(this.panel() === action ? null : action);
  }

  canSubmit(): boolean {
    const t = this.text().trim();
    switch (this.panel()) {
      case 'request_info': return t.length >= 5;
      case 'verify': return t.length >= 3 && !!this.residentId() && (this.reportEvidences().length > 0 || this.withoutEvidence());
      case 'notify': return true;
      case 'defend': return t.length >= 10;
      case 'resolve': return !!this.outcome() && t.length >= 20;
      case 'archive': return t.length >= 10;
      case 'add_evidence': return this.files().length > 0;
      case 'edit': return t.length >= 3 && this.secondary().trim().length >= 10;
      default: return false;
    }
  }

  async submit(): Promise<void> {
    const id = this.caseId();
    const t = this.text().trim();
    const panel = this.panel();
    if (!panel || !this.canSubmit()) return;
    const requests: Record<NonNullable<Panel>, [() => Promise<CaseDetail>, string]> = {
      request_info: [() => firstValueFrom(this.api.act(id, 'request-info', { message: t })), 'Se solicitó completar el reporte.'],
      verify: [() => firstValueFrom(this.api.act(id, 'verify', {
        rule_reference: t, notes: this.secondary().trim(), resident_id: this.residentId(), without_evidence: this.withoutEvidence(),
      })), 'Reporte verificado contra el reglamento.'],
      notify: [() => firstValueFrom(this.api.act(id, 'notify', {
        defense_deadline: this.deadline() ? new Date(this.deadline()).toISOString() : null, message: t,
      })), 'Residente notificado.'],
      defend: [() => firstValueFrom(this.api.defend(id, t, this.files())), 'Descargo presentado.'],
      resolve: [() => firstValueFrom(this.api.act(id, 'resolve', {
        outcome: this.outcome(), resolution: t, measures: this.secondary().trim(),
      })), 'Expediente resuelto.'],
      archive: [() => firstValueFrom(this.api.act(id, 'archive', { reason: t })), 'Expediente archivado.'],
      add_evidence: [() => firstValueFrom(this.api.addEvidence(id, this.files())), 'Evidencias adjuntadas.'],
      edit: [() => firstValueFrom(this.api.update(id, { reason: t, description: this.secondary().trim() })), 'Información del reporte completada.'],
    };
    const [request, message] = requests[panel];
    await this.run(request, message);
  }

  private async run(request: () => Promise<CaseDetail>, message: string): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      this.detail.set(await request());
      this.panel.set(null);
      this.changed.emit(message);
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'No se pudo completar la acción.'));
    } finally {
      this.busy.set(false);
    }
  }

  async download(evidence: Evidence): Promise<void> {
    try {
      const blob = await firstValueFrom(this.api.download(this.caseId(), evidence.id));
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = evidence.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'No se pudo descargar la evidencia.'));
    }
  }

  stepState(index: number): 'done' | 'current' | 'todo' {
    const current = this.stepIndex();
    if (this.detail()?.status === 'ARCHIVED') return 'todo';
    if (index < current || this.detail()?.status === 'RESOLVED') return 'done';
    return index === current ? 'current' : 'todo';
  }

  dateTime(value: string | null): string {
    if (!value) return '—';
    return new Intl.DateTimeFormat('es-BO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
      .format(new Date(value));
  }

  size(bytes: number): string {
    return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  minDeadline(): string {
    const now = new Date(Date.now() + 3600000);
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }

  isImage(name: string): boolean {
    return /\.(png|jpe?g|webp)$/i.test(name);
  }

  statusLabel(value: string | null): string {
    return this.options().statuses.find((s) => s.value === value)?.label ?? '';
  }
}
