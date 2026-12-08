import { ChangeDetectionStrategy, Component, OnChanges, computed, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { apiErrorMessage } from '../../../core/api-error';
import { IconComponent } from '../../../shared/ui/icon.component';
import { ParkingApi } from './parking.api';
import { ParkingOptions, SpotAction, SpotDetail } from './parking.models';

/** Panel lateral de una plaza: asignación permanente, ocupación temporal, edición e historial. */
@Component({
  selector: 'taji-cu41-spot-drawer',
  imports: [IconComponent],
  templateUrl: './spot-drawer.component.html',
  styleUrl: './spot-drawer.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpotDrawerComponent implements OnChanges {
  private readonly api = inject(ParkingApi);

  readonly spotId = input.required<number>();
  readonly options = input.required<ParkingOptions>();
  readonly closed = output<void>();
  readonly changed = output<string>();
  readonly failed = output<string>();

  readonly spot = signal<SpotDetail | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly unitId = signal<number | null>(null);
  readonly notes = signal('');
  readonly vehicleId = signal<number | null>(null);
  readonly plate = signal('');
  readonly editing = signal(false);
  readonly code = signal('');
  readonly location = signal('');
  readonly confirmUnassign = signal(false);

  readonly perms = computed(() => this.options().permissions);

  readonly assignMessage = (s: SpotDetail) => `Plaza ${s.code} asignada a la unidad ${s.assignment?.unit.code}.`;
  readonly unassignMessage = (s: SpotDetail) => `Plaza ${s.code} desasignada.`;
  readonly occupyMessage = (s: SpotDetail) => `Ocupación registrada: ${s.occupancy?.vehicle.plate} en la plaza ${s.code}.`;
  readonly releaseMessage = (s: SpotDetail) => `Plaza ${s.code} liberada; conserva su asignación.`;

  ngOnChanges(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loadError.set(null);
    try {
      const spot = await firstValueFrom(this.api.spot(this.spotId()));
      this.spot.set(spot);
      this.vehicleId.set(spot.authorized_vehicles.length === 1 ? spot.authorized_vehicles[0].id : null);
    } catch (error) {
      this.loadError.set(apiErrorMessage(error, 'No se pudo cargar la plaza.'));
    }
  }

  async act(action: SpotAction, message: (spot: SpotDetail) => string): Promise<void> {
    const body = action === 'assign' ? { unit_id: this.unitId(), notes: this.notes().trim() }
      : action === 'occupy' ? (this.vehicleId() ? { vehicle_id: this.vehicleId() } : { plate: this.plate().trim() })
      : {};
    await this.run(() => firstValueFrom(this.api.spotAction(this.spotId(), action, body)), message);
    this.confirmUnassign.set(false);
  }

  startEdit(): void {
    const spot = this.spot();
    if (!spot) return;
    this.code.set(spot.code);
    this.location.set(spot.location);
    this.editing.set(true);
  }

  async saveEdit(): Promise<void> {
    await this.run(
      () => firstValueFrom(this.api.updateSpot(this.spotId(), { code: this.code().trim(), location: this.location().trim() })),
      (s) => `Plaza ${s.code} actualizada.`,
    );
    this.editing.set(false);
  }

  async toggleActive(): Promise<void> {
    const active = !this.spot()?.is_active;
    await this.run(() => firstValueFrom(this.api.updateSpot(this.spotId(), { is_active: active })),
      (s) => `Plaza ${s.code} ${active ? 'activada' : 'desactivada'}.`);
  }

  private async run(request: () => Promise<SpotDetail>, message: (spot: SpotDetail) => string): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const spot = await request();
      this.spot.set(spot);
      this.unitId.set(null);
      this.notes.set('');
      this.plate.set('');
      this.vehicleId.set(spot.authorized_vehicles.length === 1 ? spot.authorized_vehicles[0].id : null);
      this.changed.emit(message(spot));
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'No se pudo completar la operación.'));
    } finally {
      this.busy.set(false);
    }
  }

  dateTime(value: string | null): string {
    if (!value) return 'Vigente';
    return new Intl.DateTimeFormat('es-BO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
      .format(new Date(value));
  }
}
