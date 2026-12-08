import { ChangeDetectionStrategy, Component, OnChanges, computed, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { apiErrorMessage } from '../../../core/api-error';
import { IconComponent } from '../../../shared/ui/icon.component';
import { PetFormComponent } from './pet-form.component';
import { PetCommand, PetsApi } from './pets.api';
import { DOC_ICON, LinkOptions, PetAction, PetDetail, PetDocument, PetOptions, STATUS_ICON } from './pets.models';

type Panel = 'approve' | 'request_correction' | 'reject' | 'transfer' | 'deactivate' | 'link' | null;

export const ACTION_META: Partial<Record<PetAction, { label: string; icon: string; tone: 'primary' | 'secondary' | 'danger' }>> = {
  approve: { label: 'Autorizar', icon: 'check', tone: 'primary' },
  request_correction: { label: 'Solicitar corrección', icon: 'alert-triangle', tone: 'secondary' },
  reject: { label: 'Rechazar', icon: 'x-circle', tone: 'secondary' },
  edit: { label: 'Editar datos', icon: 'edit-2', tone: 'secondary' },
  transfer: { label: 'Cambiar unidad o responsable', icon: 'git-branch', tone: 'secondary' },
  link: { label: 'Vincular expediente', icon: 'link', tone: 'secondary' },
  deactivate: { label: 'Dar de baja', icon: 'ban', tone: 'danger' },
};
const PANEL_ACTIONS: PetAction[] = ['approve', 'request_correction', 'reject', 'edit', 'transfer', 'link', 'deactivate'];

/** Ficha de la mascota: datos, documentos exigidos, revisión, observaciones, vínculos e historial. */
@Component({
  selector: 'taji-cu43-pet-detail',
  imports: [IconComponent, PetFormComponent],
  templateUrl: './pet-detail.component.html',
  styleUrl: './pet-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PetDetailComponent implements OnChanges {
  private readonly api = inject(PetsApi);

  readonly petId = input.required<number>();
  readonly options = input.required<PetOptions>();
  readonly closed = output<void>();
  readonly changed = output<string>();

  readonly statusIcon = STATUS_ICON;
  readonly docIcon = DOC_ICON;
  readonly actionMeta = ACTION_META;
  readonly detail = signal<PetDetail | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly panel = signal<Panel>(null);
  readonly editing = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly uploadingFor = signal<number | 'extra' | null>(null);
  readonly observing = signal<number | null>(null);
  readonly showReplaced = signal(false);

  // Campos de los paneles.
  readonly note = signal('');
  readonly confirm = signal(false);
  readonly unitId = signal<number | null>(null);
  readonly residentId = signal<number | null>(null);
  readonly linkOptions = signal<LinkOptions | null>(null);
  readonly linkTarget = signal('');

  readonly actions = computed(() => this.detail()?.allowed_actions ?? []);
  readonly toolbar = computed(() => PANEL_ACTIONS.filter((a) => this.actions().includes(a)));
  readonly currentDocs = computed(() => (this.detail()?.documents ?? []).filter((d) => d.is_current));
  readonly extraDocs = computed(() => this.currentDocs().filter((d) => d.requirement_id === null));
  readonly replacedDocs = computed(() => (this.detail()?.documents ?? []).filter((d) => !d.is_current));
  readonly privateView = computed(() => !this.options().permissions.security);
  readonly accept = computed(() => this.options().limits.extensions.map((e) => '.' + e).join(','));
  readonly transferResidents = computed(() => {
    const unit = this.unitId() ?? this.detail()?.unit.id;
    return this.options().residents.filter((r) => unit !== undefined && r.unit_ids.includes(unit));
  });

  ngOnChanges(): void {
    this.panel.set(null);
    void this.load();
  }

  async load(): Promise<void> {
    this.loadError.set(null);
    try {
      this.detail.set(await firstValueFrom(this.api.get(this.petId())));
    } catch (error) {
      this.loadError.set(apiErrorMessage(error, 'No se pudo cargar la ficha de la mascota.'));
    }
  }

  open(action: PetAction): void {
    if (action === 'edit') {
      this.editing.set(true);
      return;
    }
    const panel = action as Panel;
    this.panel.set(this.panel() === panel ? null : panel);
    this.error.set(null);
    this.note.set('');
    this.confirm.set(false);
    const pet = this.detail();
    this.unitId.set(pet?.unit.id ?? null);
    this.residentId.set(pet?.resident.id ?? null);
    this.linkTarget.set('');
    if (panel === 'link' && !this.linkOptions()) void this.loadLinkOptions();
  }

  async loadLinkOptions(): Promise<void> {
    try {
      this.linkOptions.set(await firstValueFrom(this.api.linkOptions(this.petId())));
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'No se pudieron cargar los expedientes.'));
    }
  }

  selectTransferUnit(value: string): void {
    this.unitId.set(value ? Number(value) : null);
    const residents = this.transferResidents();
    const current = this.detail()?.resident.id;
    this.residentId.set(residents.some((r) => r.id === current) ? current! : residents.length === 1 ? residents[0].id : null);
  }

  /** Ejecuta una acción; si falla, recarga la ficha para no quedar con un estado desactualizado. */
  private async run(request: Promise<PetDetail>, message: string): Promise<boolean> {
    this.busy.set(true);
    this.error.set(null);
    try {
      this.detail.set(await request);
      this.panel.set(null);
      this.observing.set(null);
      this.changed.emit(message);
      return true;
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'No se pudo completar la acción.'));
      void this.load();
      return false;
    } finally {
      this.busy.set(false);
      this.uploadingFor.set(null);
    }
  }

  async submitPanel(): Promise<void> {
    const pet = this.detail();
    const panel = this.panel();
    if (!pet || !panel || this.busy()) return;
    const note = this.note().trim();
    const commands: Record<Exclude<Panel, null>, [PetCommand, object, string]> = {
      approve: ['approve', { note }, `${pet.name} fue autorizada.`],
      request_correction: ['request-correction', { note }, `Se solicitó corrección para ${pet.name}.`],
      reject: ['reject', { note }, `Se rechazó el registro de ${pet.name}.`],
      transfer: ['transfer', this.transferBody(note), `Se actualizó la unidad o el responsable de ${pet.name}.`],
      deactivate: ['deactivate', { reason: note }, `${pet.name} fue dada de baja. Su historial se conserva.`],
      link: ['links', this.linkBody(note), `Vínculo registrado para ${pet.name}.`],
    };
    const [command, body, message] = commands[panel];
    await this.run(firstValueFrom(this.api.act(pet.id, command, body)), message);
  }

  private transferBody(reason: string): object {
    const pet = this.detail()!;
    const body: Record<string, unknown> = { reason };
    if (this.unitId() && this.unitId() !== pet.unit.id) body['unit_id'] = this.unitId();
    if (this.residentId() && this.residentId() !== pet.resident.id) body['resident_id'] = this.residentId();
    return body;
  }

  private linkBody(note: string): object {
    const [kind, id] = this.linkTarget().split(':');
    return kind === 'case' ? { infraction_case_id: Number(id), note } : { incident_id: Number(id), note };
  }

  panelInvalid(): boolean {
    const panel = this.panel();
    const note = this.note().trim();
    if (panel === 'request_correction' || panel === 'reject') return !note;
    if (panel === 'deactivate') return !note || !this.confirm();
    if (panel === 'link') return !this.linkTarget();
    if (panel === 'transfer') {
      const pet = this.detail();
      return !this.unitId() || !this.residentId() || (this.unitId() === pet?.unit.id && this.residentId() === pet?.resident.id);
    }
    return false;
  }

  async upload(event: Event, requirementId: number | null): Promise<void> {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    inputEl.value = '';
    const pet = this.detail();
    if (!file || !pet) return;
    const limit = this.options().limits.max_file_mb * 1024 * 1024;
    if (file.size > limit) {
      this.error.set(`${file.name} supera el máximo de ${this.options().limits.max_file_mb} MB.`);
      return;
    }
    this.uploadingFor.set(requirementId ?? 'extra');
    await this.run(firstValueFrom(this.api.upload(pet.id, file, requirementId)), `Documento cargado para ${pet.name}.`);
  }

  async review(doc: PetDocument, decision: 'APPROVED' | 'OBSERVED'): Promise<void> {
    const pet = this.detail();
    if (!pet) return;
    if (decision === 'OBSERVED' && !this.note().trim()) {
      this.error.set('Escribe la observación para el residente.');
      return;
    }
    const note = decision === 'OBSERVED' ? this.note().trim() : '';
    const ok = await this.run(firstValueFrom(this.api.review(pet.id, doc.id, decision, note)),
      decision === 'APPROVED' ? `Documento aprobado: ${doc.type}.` : `Documento observado: ${doc.type}.`);
    if (ok) this.note.set('');
  }

  startObserve(doc: PetDocument): void {
    this.observing.set(this.observing() === doc.id ? null : doc.id);
    this.note.set('');
    this.error.set(null);
  }

  async download(doc: PetDocument): Promise<void> {
    try {
      const blob = await firstValueFrom(this.api.download(this.petId(), doc.id));
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = doc.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'No se pudo descargar el documento.'));
    }
  }

  docFor(documentId: number | null): PetDocument | undefined {
    return documentId ? this.currentDocs().find((d) => d.id === documentId) : undefined;
  }

  onEdited(pet: PetDetail): void {
    this.editing.set(false);
    this.detail.set(pet);
    this.changed.emit(`Datos de ${pet.name} actualizados.`);
  }

  date(value: string | null, withTime = false): string {
    if (!value) return '—';
    return new Intl.DateTimeFormat('es-BO', {
      day: '2-digit', month: 'short', year: 'numeric', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
    }).format(new Date(value));
  }

  size(bytes: number): string {
    return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
}
