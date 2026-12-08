import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { apiErrorMessage, apiFieldErrors } from '../../../core/api-error';
import { IconComponent } from '../../../shared/ui/icon.component';
import { ParkingApi } from './parking.api';
import { ParkingOptions, Vehicle, VehicleInput, VehicleType } from './parking.models';

/** Formulario de registro y edición de vehículos (residente + unidad autorizada). */
@Component({
  selector: 'taji-cu41-vehicle-form',
  imports: [IconComponent],
  templateUrl: './vehicle-form.component.html',
  styleUrl: './vehicle-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VehicleFormComponent implements OnInit {
  private readonly api = inject(ParkingApi);

  readonly vehicle = input<Vehicle | null>(null);
  readonly options = input.required<ParkingOptions>();
  readonly closed = output<void>();
  readonly saved = output<Vehicle>();

  readonly form = signal<VehicleInput>({
    plate: '', resident_id: 0, unit_id: 0, vehicle_type: 'CAR', brand: '', model: '', color: '', description: '',
  });
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string>>({});

  readonly units = computed(() => {
    const resident = this.options().residents.find((r) => r.id === this.form().resident_id);
    return resident ? this.options().units.filter((u) => resident.unit_ids.includes(u.id)) : [];
  });
  readonly valid = computed(() => {
    const f = this.form();
    return f.plate.trim().length >= 2 && !!f.resident_id && !!f.unit_id;
  });

  ngOnInit(): void {
    const v = this.vehicle();
    const residents = this.options().residents;
    if (v) {
      this.form.set({
        plate: v.plate, resident_id: v.resident?.id ?? 0, unit_id: v.unit?.id ?? 0, vehicle_type: v.vehicle_type,
        brand: v.brand, model: v.model, color: v.color, description: v.description,
      });
    } else if (residents.length === 1) {
      this.setResident(residents[0].id);
    }
  }

  set<K extends keyof VehicleInput>(key: K, value: VehicleInput[K]): void {
    this.form.update((f) => ({ ...f, [key]: value }));
  }

  setResident(id: number): void {
    const resident = this.options().residents.find((r) => r.id === id);
    const unitIds = resident?.unit_ids ?? [];
    this.form.update((f) => ({
      ...f, resident_id: id, unit_id: unitIds.includes(f.unit_id) ? f.unit_id : unitIds.length === 1 ? unitIds[0] : 0,
    }));
  }

  setType(value: string): void {
    this.set('vehicle_type', value as VehicleType);
  }

  async submit(): Promise<void> {
    if (!this.valid()) return;
    this.saving.set(true);
    this.error.set(null);
    this.fieldErrors.set({});
    const body = { ...this.form(), plate: this.form().plate.trim() };
    try {
      const current = this.vehicle();
      const result = await firstValueFrom(current ? this.api.updateVehicle(current.id, body) : this.api.createVehicle(body));
      this.saved.emit(result);
    } catch (error) {
      this.fieldErrors.set(apiFieldErrors(error));
      this.error.set(apiErrorMessage(error, 'No se pudo guardar el vehículo.'));
    } finally {
      this.saving.set(false);
    }
  }
}
