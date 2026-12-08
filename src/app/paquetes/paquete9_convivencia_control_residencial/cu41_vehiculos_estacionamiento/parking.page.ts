import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { apiErrorMessage } from '../../../core/api-error';
import { IconComponent } from '../../../shared/ui/icon.component';
import { ParkingApi } from './parking.api';
import {
  HistoryEvent, ParkingOptions, ParkingSummary, PlateAuthorization, Spot, SpotState, Vehicle,
} from './parking.models';
import { SpotDrawerComponent } from './spot-drawer.component';
import { VehicleFormComponent } from './vehicle-form.component';

type Tab = 'spots' | 'vehicles' | 'history';

export const STATE_META: Record<SpotState, { label: string; icon: string }> = {
  AVAILABLE: { label: 'Disponibles', icon: 'parking' },
  ASSIGNED: { label: 'Asignadas · libres', icon: 'home' },
  OCCUPIED: { label: 'Ocupadas', icon: 'car' },
  INACTIVE: { label: 'Inactivas', icon: 'ban' },
};

@Component({
  selector: 'taji-cu41-parking',
  imports: [IconComponent, SpotDrawerComponent, VehicleFormComponent],
  templateUrl: './parking.page.html',
  styleUrl: './parking.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closeOverlays()' },
})
export class ParkingPage implements OnInit {
  private readonly api = inject(ParkingApi);
  private searchTimer?: ReturnType<typeof setTimeout>;

  readonly states = Object.keys(STATE_META) as SpotState[];
  readonly stateMeta = STATE_META;
  readonly options = signal<ParkingOptions | null>(null);
  readonly summary = signal<ParkingSummary | null>(null);
  readonly error = signal<string | null>(null);
  readonly notice = signal<{ type: 'ok' | 'error'; text: string } | null>(null);
  readonly tab = signal<Tab>('spots');

  readonly spots = signal<Spot[] | null>(null);
  readonly spotsLoading = signal(false);
  readonly spotSearch = signal('');
  readonly spotState = signal<SpotState | ''>('');
  readonly selectedSpotId = signal<number | null>(null);

  readonly vehicles = signal<Vehicle[] | null>(null);
  readonly vehiclesLoading = signal(false);
  readonly vehicleSearch = signal('');
  readonly vehicleUnit = signal<number | null>(null);
  readonly vehicleState = signal<'active' | 'inactive' | 'all'>('active');
  readonly editingVehicle = signal<Vehicle | 'new' | null>(null);
  readonly confirmDeactivate = signal<Vehicle | null>(null);

  readonly history = signal<HistoryEvent[] | null>(null);
  readonly historyFilter = signal<'' | 'parking_spot' | 'parking_vehicle'>('');

  readonly plateQuery = signal('');
  readonly plateResult = signal<PlateAuthorization | null>(null);
  readonly plateLoading = signal(false);

  readonly spotFormOpen = signal(false);
  readonly spotCode = signal('');
  readonly spotLocation = signal('');
  readonly savingSpot = signal(false);
  readonly busy = signal(false);

  readonly perms = computed(() => this.options()?.permissions);
  readonly occupancyRate = computed(() => {
    const s = this.summary()?.spots;
    const usable = s ? s.total - s.inactive : 0;
    return s && usable ? Math.round((s.occupied / usable) * 100) : 0;
  });

  ngOnInit(): void {
    void this.boot();
  }

  async boot(): Promise<void> {
    this.error.set(null);
    try {
      this.options.set(await firstValueFrom(this.api.options()));
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'No se pudo cargar el módulo de estacionamientos.'));
      return;
    }
    await Promise.all([this.loadSummary(), this.loadSpots()]);
  }

  async loadSummary(): Promise<void> {
    try {
      this.summary.set(await firstValueFrom(this.api.summary()));
    } catch {
      this.summary.set(null);
    }
  }

  async loadSpots(): Promise<void> {
    this.spotsLoading.set(true);
    try {
      const page = await firstValueFrom(this.api.spots({ search: this.spotSearch(), state: this.spotState() }));
      this.spots.set(page.results);
    } catch (error) {
      this.spots.set([]);
      this.flash('error', apiErrorMessage(error, 'No se pudieron cargar las plazas.'));
    } finally {
      this.spotsLoading.set(false);
    }
  }

  async loadVehicles(): Promise<void> {
    this.vehiclesLoading.set(true);
    try {
      const page = await firstValueFrom(this.api.vehicles({
        search: this.vehicleSearch(), unit_id: this.vehicleUnit(), state: this.vehicleState(),
      }));
      this.vehicles.set(page.results);
    } catch (error) {
      this.vehicles.set([]);
      this.flash('error', apiErrorMessage(error, 'No se pudieron cargar los vehículos.'));
    } finally {
      this.vehiclesLoading.set(false);
    }
  }

  async loadHistory(): Promise<void> {
    this.history.set(null);
    try {
      this.history.set((await firstValueFrom(this.api.history({ resource: this.historyFilter() }))).results);
    } catch (error) {
      this.history.set([]);
      this.flash('error', apiErrorMessage(error, 'No se pudo cargar el historial.'));
    }
  }

  selectTab(tab: Tab): void {
    this.tab.set(tab);
    if (tab === 'vehicles' && this.vehicles() === null) void this.loadVehicles();
    if (tab === 'history') void this.loadHistory();
  }

  debounce(target: 'spots' | 'vehicles', value: string): void {
    (target === 'spots' ? this.spotSearch : this.vehicleSearch).set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void (target === 'spots' ? this.loadSpots() : this.loadVehicles()), 300);
  }

  filterState(state: SpotState | ''): void {
    this.spotState.set(this.spotState() === state ? '' : state);
    void this.loadSpots();
  }

  async checkPlate(): Promise<void> {
    const plate = this.plateQuery().trim();
    if (!plate) return;
    this.plateLoading.set(true);
    try {
      this.plateResult.set(await firstValueFrom(this.api.authorization(plate)));
    } catch (error) {
      this.plateResult.set(null);
      this.flash('error', apiErrorMessage(error, 'No se pudo verificar la placa.'));
    } finally {
      this.plateLoading.set(false);
    }
  }

  openSpotForm(): void {
    this.spotCode.set('');
    this.spotLocation.set('');
    this.spotFormOpen.set(true);
  }

  async saveSpot(): Promise<void> {
    const code = this.spotCode().trim();
    if (!code) return;
    this.savingSpot.set(true);
    try {
      const spot = await firstValueFrom(this.api.createSpot({ code, location: this.spotLocation().trim() }));
      this.spotFormOpen.set(false);
      this.flash('ok', `Plaza ${spot.code} registrada.`);
      await this.refreshAll();
    } catch (error) {
      this.flash('error', apiErrorMessage(error, 'No se pudo registrar la plaza.'));
    } finally {
      this.savingSpot.set(false);
    }
  }

  async deactivate(vehicle: Vehicle): Promise<void> {
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.deactivateVehicle(vehicle.id));
      this.confirmDeactivate.set(null);
      this.flash('ok', `Vehículo ${vehicle.plate} dado de baja.`);
      await this.refreshAll();
    } catch (error) {
      this.confirmDeactivate.set(null);
      this.flash('error', apiErrorMessage(error, 'No se pudo dar de baja el vehículo.'));
    } finally {
      this.busy.set(false);
    }
  }

  onVehicleSaved(vehicle: Vehicle, created: boolean): void {
    this.editingVehicle.set(null);
    this.flash('ok', created ? `Vehículo ${vehicle.plate} registrado.` : `Vehículo ${vehicle.plate} actualizado.`);
    void this.refreshAll();
  }

  onSpotChanged(message: string): void {
    this.flash('ok', message);
    void this.refreshAll();
  }

  async refreshAll(): Promise<void> {
    const tasks: Promise<void>[] = [this.loadSummary(), this.loadSpots()];
    if (this.vehicles() !== null) tasks.push(this.loadVehicles());
    if (this.tab() === 'history') tasks.push(this.loadHistory());
    if (this.plateResult()) tasks.push(this.checkPlate());
    await Promise.all(tasks);
  }

  closeOverlays(): void {
    this.spotFormOpen.set(false);
    this.confirmDeactivate.set(null);
    this.editingVehicle.set(null);
    this.selectedSpotId.set(null);
  }

  flash(type: 'ok' | 'error', text: string): void {
    this.notice.set({ type, text });
  }

  dateTime(value: string | null): string {
    if (!value) return '—';
    return new Intl.DateTimeFormat('es-BO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
      .format(new Date(value));
  }

  historyIcon(action: string): string {
    if (action.includes('OCCUPIED')) return 'car';
    if (action.includes('RELEASED')) return 'log-out';
    if (action.includes('UNASSIGNED') || action.includes('DEACTIVATED')) return 'x-circle';
    if (action.includes('ASSIGNED')) return 'link';
    return action.includes('VEHICLE') ? 'car' : 'parking';
  }
}
