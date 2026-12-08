import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { apiErrorMessage } from '../../../core/api-error';
import { IconComponent } from '../../../shared/ui/icon.component';
import { PetDetailComponent } from './pet-detail.component';
import { PetFormComponent } from './pet-form.component';
import { PetsApi } from './pets.api';
import { RequirementsDialogComponent } from './requirements-dialog.component';
import { PetDetail, PetOptions, PetQuery, PetStatus, PetSummary, PetSummaryCounts, Species, STATUS_ICON } from './pets.models';

const SPECIES_EMOJI: Record<Species, string> = { DOG: '🐕', CAT: '🐈', BIRD: '🦜', OTHER: '🐾' };

/** CU43 — padrón de mascotas: indicadores, filtros, registro, ficha y requisitos del condominio. */
@Component({
  selector: 'taji-cu43-pets',
  imports: [IconComponent, PetFormComponent, PetDetailComponent, RequirementsDialogComponent],
  templateUrl: './pets.page.html',
  styleUrl: './pets.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closeOverlays()' },
})
export class PetsPage implements OnInit {
  private readonly api = inject(PetsApi);
  private searchTimer?: ReturnType<typeof setTimeout>;

  readonly statusIcon = STATUS_ICON;
  readonly emoji = SPECIES_EMOJI;
  readonly options = signal<PetOptions | null>(null);
  readonly error = signal<string | null>(null);
  readonly notice = signal<{ type: 'ok' | 'error'; text: string } | null>(null);
  readonly pets = signal<PetSummary[] | null>(null);
  readonly counts = signal<PetSummaryCounts | null>(null);
  readonly loading = signal(false);
  readonly status = signal<PetStatus | 'INACTIVE' | ''>('');
  readonly species = signal<Species | ''>('');
  readonly unitId = signal<number | null>(null);
  readonly search = signal('');
  readonly formOpen = signal(false);
  readonly requirementsOpen = signal(false);
  readonly selectedId = signal<number | null>(null);

  readonly perms = computed(() => this.options()?.permissions);
  readonly canRegister = computed(() => !!this.perms()?.manage || !!this.perms()?.resident);
  readonly filtered = computed(() => !!(this.status() || this.species() || this.unitId() || this.search()));

  ngOnInit(): void {
    void this.boot();
  }

  async boot(): Promise<void> {
    this.error.set(null);
    try {
      this.options.set(await firstValueFrom(this.api.options()));
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'No se pudo cargar el padrón de mascotas.'));
      return;
    }
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    const query: PetQuery = { status: this.status(), species: this.species(), unit_id: this.unitId(), search: this.search() };
    try {
      const [page, counts] = await Promise.all([firstValueFrom(this.api.list(query)), firstValueFrom(this.api.summary())]);
      this.pets.set(page.results);
      this.counts.set(counts);
    } catch (error) {
      this.pets.set([]);
      this.notice.set({ type: 'error', text: apiErrorMessage(error, 'No se pudo cargar el padrón.') });
    } finally {
      this.loading.set(false);
    }
  }

  setStatus(status: PetStatus | 'INACTIVE' | ''): void {
    this.status.set(this.status() === status ? '' : status);
    void this.load();
  }

  setSpecies(value: string): void {
    this.species.set(value as Species | '');
    void this.load();
  }

  setUnit(value: string): void {
    this.unitId.set(value ? Number(value) : null);
    void this.load();
  }

  onSearch(value: string): void {
    this.search.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.load(), 300);
  }

  clearFilters(): void {
    this.status.set('');
    this.species.set('');
    this.unitId.set(null);
    this.search.set('');
    void this.load();
  }

  onCreated(pet: PetDetail): void {
    this.formOpen.set(false);
    const pending = pet.requirements.filter((r) => r.status === 'MISSING').length;
    this.notice.set({
      type: 'ok',
      text: pending
        ? `${pet.name} quedó registrada. Carga ${pending} documento(s) exigido(s) por el reglamento para su revisión.`
        : `${pet.name} quedó registrada y pendiente de revisión.`,
    });
    void this.load();
    this.selectedId.set(pet.id);
  }

  onChanged(message: string): void {
    this.notice.set({ type: 'ok', text: message });
    void this.load();
  }

  async onRequirementsChanged(): Promise<void> {
    try {
      this.options.set(await firstValueFrom(this.api.options()));
    } catch {
      /* el catálogo anterior sigue siendo válido */
    }
  }

  closeOverlays(): void {
    this.formOpen.set(false);
    this.requirementsOpen.set(false);
    this.selectedId.set(null);
  }
}
