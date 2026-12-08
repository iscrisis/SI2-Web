import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { routes } from '../../../app.routes';
import { AppConfigService } from '../../../core/api/app-config.service';
import { ParkingOptions, ParkingSummary, Spot, SpotDetail, Vehicle } from './parking.models';
import { ParkingPage } from './parking.page';
import { SpotDrawerComponent } from './spot-drawer.component';
import { VehicleFormComponent } from './vehicle-form.component';

const BASE = '/api/v1/paquete9/cu41/';

const options = (permissions: Partial<ParkingOptions['permissions']> = {}): ParkingOptions => ({
  units: [{ id: 1, code: 'A-101' }, { id: 2, code: 'B-202' }],
  residents: [{ id: 5, name: 'Ana Residente', unit_ids: [1] }, { id: 6, name: 'Luis Vecino', unit_ids: [2] }],
  vehicle_types: [{ value: 'CAR', label: 'Automóvil' }, { value: 'MOTORCYCLE', label: 'Motocicleta' }],
  permissions: { manage_parking: true, manage_vehicles: true, operate: true, resident: false, history: true, ...permissions },
});

const summary: ParkingSummary = {
  spots: { total: 4, available: 1, assigned_free: 1, occupied: 1, inactive: 1 }, vehicles: { active: 3, parked: 1 },
};

const spot = (overrides: Partial<Spot> = {}): Spot => ({
  id: 10, code: 'E-01', location: 'Sótano 1', is_active: true, state: 'ASSIGNED', state_label: 'Asignada · libre',
  assignment: { id: 3, unit: { id: 1, code: 'A-101' }, started_at: '2026-12-01T10:00:00Z', notes: '' },
  occupancy: null, authorized_vehicles: [{ id: 7, plate: 'ABC123', label: 'Automóvil' }], ...overrides,
});

const detail = (overrides: Partial<SpotDetail> = {}): SpotDetail => ({
  ...spot(), assignment_history: [], occupancy_history: [], ...overrides,
});

const vehicle = (overrides: Partial<Vehicle> = {}): Vehicle => ({
  id: 7, plate: 'ABC123', vehicle_type: 'CAR', vehicle_type_label: 'Automóvil', brand: 'Toyota', model: 'Yaris', color: 'Gris',
  description: '', is_active: true, resident: { id: 5, name: 'Ana Residente' }, unit: { id: 1, code: 'A-101' },
  authorized_spots: [{ id: 10, code: 'E-01' }], current_spot: null, created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z', deactivated_at: null, ...overrides,
});

const providers = () => [
  provideHttpClient(), provideHttpClientTesting(),
  { provide: AppConfigService, useValue: { endpoint: (path: string) => '/api/v1' + path, config: () => ({ requestTimeoutMs: 12000 }) } },
];

async function settle(fixture: ComponentFixture<unknown>) {
  await fixture.whenStable();
  fixture.detectChanges();
}

const text = (fixture: ComponentFixture<unknown>) => (fixture.nativeElement as HTMLElement).textContent ?? '';

describe('CU41 Vehículos y estacionamientos — página', () => {
  let fixture: ComponentFixture<ParkingPage>;
  let page: ParkingPage;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ParkingPage], providers: providers() });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ParkingPage);
    page = fixture.componentInstance;
  });

  afterEach(() => http.verify());

  const one = (path: string): TestRequest => http.expectOne((r) => r.url === BASE + path);

  async function boot(opts = options(), spots: Spot[] = [spot(), spot({ id: 11, code: 'E-02', state: 'OCCUPIED',
    state_label: 'Ocupada', occupancy: { id: 1, entered_at: '2026-12-08T10:00:00Z', vehicle: { id: 7, plate: 'ABC123' }, registered_by: null } })]) {
    fixture.detectChanges();
    one('options/').flush(opts);
    await fixture.whenStable();
    one('summary/').flush(summary);
    one('spots/').flush({ results: spots });
    await settle(fixture);
  }

  it('muestra el panel general, el mapa visual de plazas y la verificación de placa', async () => {
    await boot();
    const content = text(fixture);
    expect(content).toContain('4 plazas');
    expect(content).toContain('3 vehículos activos');
    expect(content).toContain('33%');
    expect(content).toContain('E-01');
    expect(content).toContain('Unidad A-101');
    expect(content).toContain('Verificar autorización');
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.spot.st-OCCUPIED').length).toBe(1);
  });

  it('filtra plazas por estado y búsqueda', async () => {
    await boot();
    page.filterState('OCCUPIED');
    const request = one('spots/');
    expect(request.request.params.get('state')).toBe('OCCUPIED');
    request.flush({ results: [] });
    await settle(fixture);
    expect(text(fixture)).toContain('No hay plazas con esos filtros.');
  });

  it('estado vacío con acción para registrar la primera plaza y registro de plaza', async () => {
    await boot(options(), []);
    expect(text(fixture)).toContain('Aún no hay plazas registradas.');
    page.openSpotForm();
    page.spotCode.set('s1-014');
    const saving = page.saveSpot();
    const create = one('spots/');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ code: 's1-014', location: '' });
    create.flush(detail({ code: 'S1-014' }));
    await fixture.whenStable();
    one('summary/').flush(summary);
    one('spots/').flush({ results: [spot({ code: 'S1-014' })] });
    await saving;
    await settle(fixture);
    expect(text(fixture)).toContain('Plaza S1-014 registrada.');
  });

  it('muestra el conflicto de código duplicado', async () => {
    await boot();
    page.spotCode.set('E-01');
    const saving = page.saveSpot();
    one('spots/').flush({ detail: 'Ya existe una plaza con el código E-01 en este condominio.' }, { status: 409, statusText: 'Conflict' });
    await saving;
    await settle(fixture);
    expect(text(fixture)).toContain('Ya existe una plaza con el código E-01');
  });

  it('verifica una placa y muestra plazas autorizadas', async () => {
    await boot();
    page.plateQuery.set('abc 123');
    const checking = page.checkPlate();
    const request = one('authorizations/');
    expect(request.request.params.get('plate')).toBe('abc 123');
    request.flush({ plate: 'ABC123', authorized: true, reason: '', vehicle: vehicle(), spots: [spot()] });
    await checking;
    await settle(fixture);
    expect(text(fixture)).toContain('Autorizado');
    expect(text(fixture)).toContain('E-01 · Asignada · libre');
  });

  it('lista vehículos, filtra y da de baja con confirmación', async () => {
    await boot();
    page.selectTab('vehicles');
    one('vehicles/').flush({ results: [vehicle()] });
    await settle(fixture);
    expect(text(fixture)).toContain('ABC123');
    expect(text(fixture)).toContain('Ana Residente');
    page.confirmDeactivate.set(vehicle());
    fixture.detectChanges();
    expect(text(fixture)).toContain('Su historial se conserva');
    const removing = page.deactivate(vehicle());
    const request = one('vehicles/7/');
    expect(request.request.method).toBe('DELETE');
    request.flush(vehicle({ is_active: false }));
    await fixture.whenStable();
    one('summary/').flush(summary);
    one('spots/').flush({ results: [] });
    one('vehicles/').flush({ results: [] });
    await removing;
    await settle(fixture);
    expect(text(fixture)).toContain('Vehículo ABC123 dado de baja.');
  });

  it('el residente no ve verificación de placa, nueva plaza ni trazabilidad', async () => {
    await boot(options({ manage_parking: false, manage_vehicles: false, operate: false, resident: true, history: false }), []);
    const content = text(fixture);
    expect(content).not.toContain('Verificar autorización');
    expect(content).not.toContain('Nueva plaza');
    expect(content).not.toContain('Trazabilidad');
    expect(content).toContain('Registrar vehículo');
    expect(content).toContain('Tus unidades aún no tienen plazas asignadas.');
  });

  it('muestra el historial de operaciones', async () => {
    await boot();
    page.selectTab('history');
    one('history/').flush({ results: [{ id: 1, action: 'CU41_SPOT_OCCUPIED', action_label: 'Ocupación registrada',
      resource: 'parking_spot', resource_id: '10', description: 'Vehículo ABC123 ocupa la plaza E-01.',
      actor: { id: 2, name: 'Guardia Uno' }, occurred_at: '2026-12-08T10:00:00Z' }] });
    await settle(fixture);
    expect(text(fixture)).toContain('Ocupación registrada');
    expect(text(fixture)).toContain('Guardia Uno');
  });

  it('muestra error con reintento si no carga', async () => {
    fixture.detectChanges();
    one('options/').flush({ detail: 'Selecciona un condominio activo.' }, { status: 403, statusText: 'Forbidden' });
    await settle(fixture);
    expect(text(fixture)).toContain('Selecciona un condominio activo.');
    expect(text(fixture)).toContain('Reintentar');
  });

  it('la ruta está protegida por permisos', () => {
    const route = routes.flatMap((r) => r.children ?? [r]).find((r) => r.path === 'convivencia/vehiculos-estacionamiento');
    expect(route?.canActivate?.length).toBe(1);
  });
});

describe('CU41 — panel de plaza', () => {
  let fixture: ComponentFixture<SpotDrawerComponent>;
  let drawer: SpotDrawerComponent;
  let http: HttpTestingController;
  const messages: string[] = [];

  async function open(opts = options(), data = detail()) {
    TestBed.configureTestingModule({ imports: [SpotDrawerComponent], providers: providers() });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SpotDrawerComponent);
    drawer = fixture.componentInstance;
    fixture.componentRef.setInput('spotId', 10);
    fixture.componentRef.setInput('options', opts);
    drawer.changed.subscribe((m) => messages.push(m));
    fixture.detectChanges();
    http.expectOne(BASE + 'spots/10/').flush(data);
    await settle(fixture);
  }

  afterEach(() => http.verify());

  it('asigna una plaza disponible a una unidad', async () => {
    await open(options(), detail({ state: 'AVAILABLE', state_label: 'Disponible', assignment: null, authorized_vehicles: [] }));
    expect(text(fixture)).toContain('Asignar plaza');
    drawer.unitId.set(2);
    const acting = drawer.act('assign', drawer.assignMessage);
    const request = http.expectOne(BASE + 'spots/10/assign/');
    expect(request.request.body).toEqual({ unit_id: 2, notes: '' });
    request.flush(detail({ assignment: { id: 4, unit: { id: 2, code: 'B-202' }, started_at: '2026-12-08T10:00:00Z', notes: '' } }));
    await acting;
    await settle(fixture);
    expect(messages.at(-1)).toBe('Plaza E-01 asignada a la unidad B-202.');
    expect(text(fixture)).toContain('Unidad B-202');
  });

  it('registra ocupación con el vehículo autorizado y la liberación conserva la asignación', async () => {
    await open();
    expect(drawer.vehicleId()).toBe(7);
    const occupying = drawer.act('occupy', drawer.occupyMessage);
    const occupy = http.expectOne(BASE + 'spots/10/occupy/');
    expect(occupy.request.body).toEqual({ vehicle_id: 7 });
    occupy.flush(detail({ state: 'OCCUPIED', state_label: 'Ocupada',
      occupancy: { id: 1, entered_at: '2026-12-08T10:00:00Z', vehicle: { id: 7, plate: 'ABC123' }, registered_by: { id: 2, name: 'Guardia' } } }));
    await occupying;
    await settle(fixture);
    expect(text(fixture)).toContain('Registrar salida y liberar');
    const releasing = drawer.act('release', drawer.releaseMessage);
    http.expectOne(BASE + 'spots/10/release/').flush(detail());
    await releasing;
    await settle(fixture);
    expect(text(fixture)).toContain('La asignación a la unidad A-101 se mantiene.');
    expect(messages.at(-1)).toContain('conserva su asignación');
  });

  it('muestra el rechazo del servidor para un vehículo no autorizado', async () => {
    await open();
    drawer.vehicleId.set(null);
    drawer.plate.set('NOPE1');
    const acting = drawer.act('occupy', drawer.occupyMessage);
    const request = http.expectOne(BASE + 'spots/10/occupy/');
    expect(request.request.body).toEqual({ plate: 'NOPE1' });
    request.flush({ detail: 'El vehículo NOPE1 no está autorizado.' }, { status: 409, statusText: 'Conflict' });
    await acting;
    await settle(fixture);
    expect(text(fixture)).toContain('El vehículo NOPE1 no está autorizado.');
  });

  it('seguridad no ve acciones de asignación ni administración', async () => {
    await open(options({ manage_parking: false, manage_vehicles: false }));
    expect(text(fixture)).not.toContain('Desasignar');
    expect(text(fixture)).not.toContain('Administración');
    expect(text(fixture)).toContain('Registrar ocupación');
  });
});

describe('CU41 — formulario de vehículo', () => {
  let fixture: ComponentFixture<VehicleFormComponent>;
  let form: VehicleFormComponent;
  let http: HttpTestingController;

  function open(current: Vehicle | null = null, opts = options()) {
    TestBed.configureTestingModule({ imports: [VehicleFormComponent], providers: providers() });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(VehicleFormComponent);
    form = fixture.componentInstance;
    fixture.componentRef.setInput('vehicle', current);
    fixture.componentRef.setInput('options', opts);
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('limita las unidades a las del residente y registra el vehículo', async () => {
    open();
    expect(form.valid()).toBe(false);
    form.setResident(5);
    expect(form.units().map((u) => u.code)).toEqual(['A-101']);
    expect(form.form().unit_id).toBe(1);
    form.set('plate', ' abc-123 ');
    let saved: Vehicle | undefined;
    form.saved.subscribe((v) => (saved = v));
    const submitting = form.submit();
    const request = http.expectOne(BASE + 'vehicles/');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({ plate: 'abc-123', resident_id: 5, unit_id: 1, vehicle_type: 'CAR' });
    request.flush(vehicle());
    await submitting;
    expect(saved?.plate).toBe('ABC123');
  });

  it('muestra errores de duplicado y de validación por campo', async () => {
    open(vehicle());
    expect(form.form().plate).toBe('ABC123');
    const submitting = form.submit();
    const request = http.expectOne(BASE + 'vehicles/7/');
    expect(request.request.method).toBe('PATCH');
    request.flush({ error: { code: 'validation_error', message: 'Revisa los campos indicados.', fields: { unit_id: ['El residente no tiene un vínculo activo con esa unidad.'] } } }, { status: 400, statusText: 'Bad Request' });
    await submitting;
    await settle(fixture);
    expect(form.fieldErrors()['unit_id']).toBe('El residente no tiene un vínculo activo con esa unidad.');
    expect(text(fixture)).toContain('El residente no tiene un vínculo activo con esa unidad.');
  });

  it('un residente con una sola ficha queda preseleccionado', () => {
    open(null, { ...options({ resident: true, manage_vehicles: false }), residents: [{ id: 5, name: 'Ana', unit_ids: [1] }] });
    expect(form.form().resident_id).toBe(5);
    expect(form.form().unit_id).toBe(1);
  });
});
