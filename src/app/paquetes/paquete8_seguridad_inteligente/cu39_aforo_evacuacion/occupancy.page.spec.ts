import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { routes } from '../../../app.routes';
import { AppConfigService } from '../../../core/api/app-config.service';
import { AuthService } from '../../../core/auth/auth.service';
import { DrillDetail, OccupancyStatus, RollCallEntry } from './occupancy.models';
import { OccupancyPage } from './occupancy.page';

const BASE = '/api/v1/paquete8/cu39/';

function status(overrides: Partial<OccupancyStatus> = {}): OccupancyStatus {
  return {
    condominium: { id: 1, name: 'Condominio Demo', timezone: 'America/La_Paz' },
    estimated: true, as_of: '2026-12-08T15:00:00Z', occupancy: 2, capacity: 2, capacity_updated_at: null,
    level: 'full', percentage: 100, message: 'Se alcanzó el aforo máximo.',
    by_kind: { RESIDENT: 1, VISITOR: 1 },
    present: [
      { identity_key: 'person:1', person: { id: 1, name: 'Ana Residente' }, display_name: 'Ana Residente', kind: 'RESIDENT',
        kind_label: 'Residente', unit_code: 'A-101', entered_at: '2026-12-08T13:00:00Z', access_event_id: 10, flags: [] },
      { identity_key: 'document:X1', person: null, display_name: 'Luis Visitante', kind: 'VISITOR', kind_label: 'Visitante',
        unit_code: 'B-202', entered_at: '2026-12-08T14:00:00Z', access_event_id: 11, flags: ['visit_expired'] },
    ],
    incomplete: { stale_entries: 3, unidentified: 1, not_approved: 0, truncated: false },
    method: { lookback_days: 30, presence_window_hours: 24, description: 'Estimación basada en portería.' },
    active_drill: null,
    ...overrides,
  };
}

const entry = (id: number, name: string, kind: 'RESIDENT' | 'VISITOR', confirmed = false): RollCallEntry => ({
  id, person: null, display_name: name, kind, kind_label: kind === 'RESIDENT' ? 'Residente' : 'Visitante',
  unit_code: 'A-101', entered_at: '2026-12-08T13:00:00Z', confirmed,
  confirmed_at: confirmed ? '2026-12-08T15:10:00Z' : null, confirmed_by: confirmed ? { id: 5, name: 'Guardia Uno' } : null,
});

function drill(overrides: Partial<DrillDetail> = {}): DrillDetail {
  return {
    id: 7, status: 'ACTIVE', status_label: 'En curso', notes: 'Simulacro de sismo', started_at: '2026-12-08T15:00:00Z',
    started_by: { id: 2, name: 'Admin Demo' }, finished_at: null, finished_by: null, capacity_at_start: 2,
    counts: { total: 2, confirmed: 0, pending: 2 },
    entries: [entry(1, 'Ana Residente', 'RESIDENT'), entry(2, 'Luis Visitante', 'VISITOR')],
    ...overrides,
  };
}

describe('CU39 Control de aforo y evacuación', () => {
  let fixture: ComponentFixture<OccupancyPage>;
  let http: HttpTestingController;
  const permissions = signal<string[]>(['manage_settings']);

  beforeEach(() => {
    permissions.set(['manage_settings']);
    TestBed.configureTestingModule({
      imports: [OccupancyPage],
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { endpoint: (path: string) => '/api/v1' + path, config: () => ({ requestTimeoutMs: 12000 }) } },
        { provide: AuthService, useValue: { user: () => ({ is_superuser: false, role: { permissions: permissions() } }) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OccupancyPage);
  });

  afterEach(() => http.verify());

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const button = (label: string) =>
    [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) => b.textContent?.includes(label))!;

  async function boot(data: OccupancyStatus = status(), active?: DrillDetail) {
    fixture.detectChanges();
    http.expectOne(BASE + 'occupancy/').flush(data);
    await fixture.whenStable();
    if (active) {
      http.expectOne(BASE + `drills/${active.id}/`).flush(active);
      await fixture.whenStable();
    }
    fixture.detectChanges();
  }

  async function settle() {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('muestra ocupación estimada, alerta de aforo, indicadores, incompletos y personas dentro', async () => {
    await boot();
    const page = text();
    expect(page).toContain('Se alcanzó el aforo máximo.');
    expect(page).toContain('de 2 personas');
    expect(page).toContain('100%');
    expect(page).toContain('Estimado');
    expect(page).toContain('Registros incompletos');
    expect(page).toContain('3 entradas sin salida');
    expect(page).toContain('Ana Residente');
    expect(page).toContain('Visita vencida');
    expect((fixture.nativeElement as HTMLElement).querySelector('.alert.lv-full')).not.toBeNull();
  });

  it('la administración configura el aforo; seguridad solo lo consulta', async () => {
    await boot(status({ capacity: null, level: 'unconfigured', percentage: null, message: 'Configura el aforo máximo.' }));
    const page = fixture.componentInstance;
    page.capacityInput.set('150');
    const saving = page.saveCapacity();
    const request = http.expectOne(BASE + 'occupancy/capacity/');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ max_occupancy: 150 });
    request.flush(status({ capacity: 150, level: 'normal', percentage: 1.3, message: 'Ocupación dentro del aforo.' }));
    await saving;
    await settle();
    expect(text()).toContain('Aforo máximo actualizado a 150 personas.');
    page.capacityInput.set('0');
    await page.saveCapacity();
    http.expectNone(BASE + 'occupancy/capacity/');

    permissions.set(['validate_visits']);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('#cu39-capacity')).toBeNull();
    expect(text()).toContain('Solo la administración puede modificarlo.');
  });

  it('inicia un simulacro con confirmación y muestra la lista fija', async () => {
    await boot();
    fixture.componentInstance.setTab('drill');
    fixture.detectChanges();
    button('Iniciar simulacro').click();
    fixture.detectChanges();
    expect(text()).toContain('¿Iniciar el simulacro ahora?');
    fixture.componentInstance.drillNotes.set('Simulacro de sismo');
    button('Sí, iniciar').click();
    const request = http.expectOne((req) => req.url === BASE + 'drills/' && req.method === 'POST');
    expect(request.request.body).toEqual({ notes: 'Simulacro de sismo' });
    request.flush(drill());
    await fixture.whenStable();
    http.expectOne(BASE + 'occupancy/').flush(status({ active_drill: drill() }));
    await settle();
    expect(text()).toContain('Simulacro #7');
    expect(text()).toContain('En la lista');
    expect(text()).toContain('Simulacro iniciado con 2 persona(s)');
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.roll-item').length).toBe(2);
  });

  it('confirma evacuaciones y actualiza los contadores', async () => {
    await boot(status({ active_drill: drill() }), drill());
    const page = fixture.componentInstance;
    page.setTab('drill');
    const confirming = page.confirm(page.activeDrill()!.entries[0]);
    http.expectOne(BASE + 'drills/7/entries/1/confirm/').flush(entry(1, 'Ana Residente', 'RESIDENT', true));
    await confirming;
    await settle();
    expect(page.activeDrill()!.counts).toEqual({ total: 2, confirmed: 1, pending: 1 });
    expect(page.progress()).toBe(50);
    expect(text()).toContain('Guardia Uno');
    await page.confirm(page.activeDrill()!.entries[0]);  // ya confirmada: no repite la petición
    http.expectNone(BASE + 'drills/7/entries/1/confirm/');
  });

  it('filtra el pase de lista por estado, tipo y búsqueda', async () => {
    const active = drill({ counts: { total: 2, confirmed: 1, pending: 1 },
      entries: [entry(1, 'Ana Residente', 'RESIDENT', true), entry(2, 'Luis Visitante', 'VISITOR')] });
    await boot(status({ active_drill: active }), active);
    const page = fixture.componentInstance;
    page.statusFilter.set('pending');
    expect(page.filteredEntries().map((e) => e.id)).toEqual([2]);
    page.statusFilter.set('confirmed');
    expect(page.filteredEntries().map((e) => e.id)).toEqual([1]);
    page.statusFilter.set('all');
    page.kindFilter.set('VISITOR');
    expect(page.filteredEntries().map((e) => e.id)).toEqual([2]);
    page.kindFilter.set('');
    page.search.set('ana');
    expect(page.filteredEntries().map((e) => e.id)).toEqual([1]);
  });

  it('finaliza el simulacro, conserva el resultado y abre el historial', async () => {
    await boot(status({ active_drill: drill() }), drill());
    const page = fixture.componentInstance;
    const finishing = page.finishDrill();
    http.expectOne(BASE + 'drills/7/finish/').flush(
      drill({ status: 'FINISHED', status_label: 'Finalizado', finished_at: '2026-12-08T15:30:00Z', counts: { total: 2, confirmed: 1, pending: 1 } }),
    );
    await fixture.whenStable();
    http.expectOne(BASE + 'occupancy/').flush(status());
    await fixture.whenStable();
    http.expectOne(BASE + 'drills/').flush({ results: [{ ...drill({ status: 'FINISHED', status_label: 'Finalizado' }), counts: { total: 2, confirmed: 1, pending: 1 } }] });
    await finishing;
    await settle();
    expect(page.activeDrill()).toBeNull();
    expect(page.tab()).toBe('history');
    expect(text()).toContain('1 confirmadas y 1 pendientes');
    expect(text()).toContain('1/2 confirmados');
  });

  it('muestra el detalle de un simulacro anterior en solo lectura y lo cierra con Escape', async () => {
    await boot();
    const page = fixture.componentInstance;
    page.setTab('history');
    http.expectOne(BASE + 'drills/').flush({ results: [drill({ status: 'FINISHED', status_label: 'Finalizado' })] });
    await settle();
    const opening = page.openHistory(page.history()![0]);
    http.expectOne(BASE + 'drills/7/').flush(drill({ status: 'FINISHED', status_label: 'Finalizado', finished_at: '2026-12-08T15:30:00Z',
      finished_by: { id: 2, name: 'Admin Demo' }, entries: [entry(1, 'Ana Residente', 'RESIDENT', true), entry(2, 'Luis Visitante', 'VISITOR')] }));
    await opening;
    await settle();
    expect(text()).toContain('solo lectura');
    expect(text()).toContain('Pendiente');
    expect((fixture.nativeElement as HTMLElement).querySelector('.drawer button.primary')).toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(page.historyDetail()).toBeNull();
  });

  it('muestra el error del backend', async () => {
    fixture.detectChanges();
    http.expectOne(BASE + 'occupancy/').flush({ error: { code: 'permission_denied', message: 'Sin permiso.' } }, { status: 403, statusText: 'Forbidden' });
    await settle();
    expect(text()).toContain('Sin permiso.');
  });
});

describe('CU39 navegación', () => {
  it('registra la ruta protegida del paquete 8', () => {
    const shell = routes.find((route) => route.children?.some((child) => child.path === 'seguridad-inteligente/aforo-evacuacion'));
    const route = shell!.children!.find((child) => child.path === 'seguridad-inteligente/aforo-evacuacion')!;
    expect(route.canActivate?.length).toBe(1);
    expect(route.loadComponent).toBeDefined();
  });
});
