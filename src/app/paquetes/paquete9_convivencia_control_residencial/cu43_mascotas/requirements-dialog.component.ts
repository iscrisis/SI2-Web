import { ChangeDetectionStrategy, Component, OnInit, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { apiErrorMessage } from '../../../core/api-error';
import { IconComponent } from '../../../shared/ui/icon.component';
import { PetsApi } from './pets.api';
import { PetOptions, Requirement, Species } from './pets.models';

/** Documentos que exige el reglamento del condominio. Sin requisitos activos no se pide ningún documento. */
@Component({
  selector: 'taji-cu43-requirements',
  imports: [IconComponent],
  templateUrl: './requirements-dialog.component.html',
  styleUrl: './pet-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RequirementsDialogComponent implements OnInit {
  private readonly api = inject(PetsApi);

  readonly options = input.required<PetOptions>();
  readonly closed = output<void>();
  readonly changed = output<void>();

  readonly items = signal<Requirement[] | null>(null);
  readonly name = signal('');
  readonly description = signal('');
  readonly species = signal<Species | ''>('');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    try {
      this.items.set((await firstValueFrom(this.api.requirements())).results);
    } catch (error) {
      this.items.set([]);
      this.error.set(apiErrorMessage(error, 'No se pudieron cargar los requisitos.'));
    }
  }

  async add(): Promise<void> {
    if (!this.name().trim() || this.busy()) return;
    await this.save({ name: this.name().trim(), description: this.description().trim(), species: this.species() });
    if (!this.error()) {
      this.name.set('');
      this.description.set('');
      this.species.set('');
    }
  }

  async toggle(item: Requirement): Promise<void> {
    await this.save({ is_active: !item.is_active }, item.id);
  }

  private async save(body: Partial<Requirement>, id?: number): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.saveRequirement(body, id));
      await this.load();
      this.changed.emit();
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'No se pudo guardar el requisito.'));
    } finally {
      this.busy.set(false);
    }
  }
}
