import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { apiErrorMessage, apiFieldErrors } from '../../../core/api-error';
import { IconComponent } from '../../../shared/ui/icon.component';
import { PetsApi } from './pets.api';
import { NewPet, PetDetail, PetOptions, Species } from './pets.models';

/** Registro o edición de una mascota. El residente solo elige entre sus unidades activas. */
@Component({
  selector: 'taji-cu43-pet-form',
  imports: [IconComponent],
  templateUrl: './pet-form.component.html',
  styleUrl: './pet-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PetFormComponent implements OnInit {
  private readonly api = inject(PetsApi);

  readonly options = input.required<PetOptions>();
  readonly pet = input<PetDetail | null>(null);
  readonly closed = output<void>();
  readonly saved = output<PetDetail>();

  readonly unitId = signal<number | null>(null);
  readonly residentId = signal<number | null>(null);
  readonly name = signal('');
  readonly species = signal<Species | ''>('');
  readonly breed = signal('');
  readonly features = signal('');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string>>({});
  readonly touched = signal(false);

  readonly editing = computed(() => !!this.pet());
  readonly unitResidents = computed(() => {
    const unit = this.unitId();
    return this.options().residents.filter((r) => unit !== null && r.unit_ids.includes(unit));
  });
  readonly requiredDocs = computed(() => {
    const species = this.species();
    return species ? this.options().requirements.filter((r) => r.species === '' || r.species === species) : [];
  });
  readonly missing = computed(() => {
    const errors: Record<string, string> = {};
    if (!this.editing() && !this.unitId()) errors['unit_id'] = 'Elige la unidad.';
    if (!this.editing() && this.options().permissions.manage && !this.residentId()) errors['resident_id'] = 'Elige al responsable.';
    if (!this.name().trim()) errors['name'] = 'Escribe el nombre.';
    if (!this.species()) errors['species'] = 'Elige la especie.';
    if (!this.features().trim()) errors['features'] = 'Describe rasgos que permitan identificarla.';
    return errors;
  });

  ngOnInit(): void {
    const pet = this.pet();
    if (pet) {
      this.name.set(pet.name);
      this.species.set(pet.species);
      this.breed.set(pet.breed);
      this.features.set(pet.features);
      return;
    }
    const units = this.options().units;
    if (units.length === 1) this.selectUnit(String(units[0].id));
  }

  selectUnit(value: string): void {
    this.unitId.set(value ? Number(value) : null);
    const residents = this.unitResidents();
    this.residentId.set(residents.length === 1 ? residents[0].id : null);
  }

  err(field: string): string | null {
    return this.fieldErrors()[field] ?? (this.touched() ? this.missing()[field] ?? null : null);
  }

  async submit(): Promise<void> {
    this.touched.set(true);
    if (Object.keys(this.missing()).length || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.fieldErrors.set({});
    const body = { name: this.name().trim(), species: this.species() as Species, breed: this.breed().trim(), features: this.features().trim() };
    try {
      const pet = this.pet();
      const result = pet
        ? await firstValueFrom(this.api.update(pet.id, body))
        : await firstValueFrom(this.api.create({
          ...body, unit_id: this.unitId()!, ...(this.options().permissions.manage ? { resident_id: this.residentId()! } : {}),
        } as NewPet));
      this.saved.emit(result);
    } catch (error) {
      this.fieldErrors.set(apiFieldErrors(error));
      this.error.set(apiErrorMessage(error, 'No se pudo guardar la mascota.'));
    } finally {
      this.busy.set(false);
    }
  }
}
