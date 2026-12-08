import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { apiErrorMessage, apiFieldErrors } from '../../../core/api-error';
import { IconComponent } from '../../../shared/ui/icon.component';
import { EvidencePickerComponent } from './evidence-picker.component';
import { InfractionsApi } from './infractions.api';
import { CaseDetail, InfractionOptions } from './infractions.models';

function localNow(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

/** Registro de una posible infracción con sus evidencias. */
@Component({
  selector: 'taji-cu42-case-form',
  imports: [IconComponent, EvidencePickerComponent],
  templateUrl: './case-form.component.html',
  styleUrl: './case-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CaseFormComponent {
  private readonly api = inject(InfractionsApi);

  readonly options = input.required<InfractionOptions>();
  readonly closed = output<void>();
  readonly created = output<CaseDetail>();

  readonly maxDate = localNow();
  readonly occurredAt = signal(localNow());
  readonly reason = signal('');
  readonly description = signal('');
  readonly unitId = signal<number | null>(null);
  readonly residentId = signal<number | null>(null);
  readonly vehicleId = signal<number | null>(null);
  readonly files = signal<File[]>([]);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string>>({});

  readonly residents = computed(() => this.options().residents.filter((r) => r.unit_ids.includes(this.unitId() ?? -1)));
  readonly vehicles = computed(() => this.options().vehicles.filter((v) => v.unit_id === this.unitId()));
  readonly valid = computed(() =>
    !!this.unitId() && this.reason().trim().length >= 3 && this.description().trim().length >= 10 && !!this.occurredAt());

  setUnit(id: number | null): void {
    this.unitId.set(id);
    if (!this.residents().some((r) => r.id === this.residentId())) this.residentId.set(this.residents().length === 1 ? this.residents()[0].id : null);
    if (!this.vehicles().some((v) => v.id === this.vehicleId())) this.vehicleId.set(null);
  }

  async submit(): Promise<void> {
    if (!this.valid()) return;
    this.saving.set(true);
    this.error.set(null);
    this.fieldErrors.set({});
    try {
      const created = await firstValueFrom(this.api.create({
        occurred_at: new Date(this.occurredAt()).toISOString(), reason: this.reason().trim(),
        description: this.description().trim(), unit_id: this.unitId()!, resident_id: this.residentId(), vehicle_id: this.vehicleId(),
      }, this.files()));
      this.created.emit(created);
    } catch (error) {
      this.fieldErrors.set(apiFieldErrors(error));
      this.error.set(apiErrorMessage(error, 'No se pudo registrar el reporte.'));
    } finally {
      this.saving.set(false);
    }
  }
}
