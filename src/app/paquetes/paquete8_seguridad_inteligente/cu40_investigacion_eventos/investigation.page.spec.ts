import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { routes } from '../../../app.routes';
import { AppConfigService } from '../../../core/api/app-config.service';
import { InvestigationApi } from './investigation.api';
import { InvestigationOptions, InvestigationResult } from './investigation.models';
import { InvestigationPage } from './investigation.page';

const BASE = '/api/v1/paquete8/cu40/investigations/';

const options: InvestigationOptions = {
  condominium: { id: 1, name: 'Condominio Demo', timezone: 'America/La_Paz' },
  defaults: { date_from: '2026-12-01', date_to: '2026-12-07' },
  limits: { max_range_days: 92, events_per_source: 300 },
  people: [{ id: 7, name: 'Ana Visitante', kind: 'Visitante' }],
  units: [{ id: 3, code: 'A-101' }],
  sources: [{ key: 'access', label: 'Accesos' }],
  rules: [{ key: 'repeated_denials', label: 'Accesos o QR rechazados repetidamente' }],
};

function result(overrides: Partial<InvestigationResult> = {}): InvestigationResult {
  const qr = (id: number, minute: number) => ({
    id: `qr:${id}`, source: 'qr' as const, source_label: 'Validaciones QR', category: 'access' as const,
    occurred_at: `2026-12-07T14:${minute}:00Z`, title: 'Validación QR rechazada', description: 'Código vencido',
    result: 'denied' as const, result_label: 'Denegado', person: { id: 7, name: 'Ana Visitante' }, unit: { id: 3, code: 'A-101' },
    reference: { model: 'security.VisitQrScan', id: String(id), public_code: '' },
  });
  return {
    condominium: { id: 1, name: 'Condominio Demo', timezone: 'America/La_Paz' },
    filters: { date_from: '2026-12-01', date_to: '2026-12-07', person: null, unit: null },
    summary: {
      total_events: 4,
      by_source: [
        { source: 'qr', label: 'Validaciones QR', count: 3, total: 3, truncated: false },
        { source: 'incident', label: 'Incidencias', count: 1, total: 1, truncated: false },
      ],
      by_result: [{ result: 'denied', label: 'Denegado', count: 3 }, { result: 'open', label: 'Abierto', count: 1 }],
      findings_by_level: { high: 0, medium: 1, low: 0 },
      text: 'Se analizaron 4 eventos. Se detectaron 1 patrón(es) para revisión.',
      notes: [],
      has_sufficient_evidence: true,
    },
    findings: [{
      rule: 'repeated_denials', level: 'medium', level_label: 'Atención media',
      title: 'Intentos de acceso rechazados repetidamente', explanation: 'Se registraron 3 rechazos.',
      event_count: 3, first_at: '2026-12-07T14:10:00Z', last_at: '2026-12-07T14:30:00Z', requires_human_review: true,
      evidence: [{ event_id: 'qr:2', source: 'qr', source_label: 'Validaciones QR', occurred_at: '2026-12-07T14:20:00Z',
                   title: 'Validación QR rechazada', result_label: 'Denegado' }],
    }],
    events: [
      qr(1, 10), qr(2, 20), qr(3, 30),
      { id: 'incident:9', source: 'incident', source_label: 'Incidencias', category: 'incident',
        occurred_at: '2026-12-07T15:00:00Z', title: 'Incidencia INC-1: Puerta forzada', description: 'Reportada',
        result: 'open', result_label: 'Abierto', person: null, unit: { id: 3, code: 'A-101' },
        reference: { model: 'incidents.Incident', id: '9', public_code: 'INC-1' } },
    ],
    ...overrides,
  };
}

describe('CU40 Investigación de eventos de seguridad', () => {
  let fixture: ComponentFixture<InvestigationPage>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [InvestigationPage],
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { endpoint: (path: string) => '/api/v1' + path, config: () => ({ requestTimeoutMs: 12000 }) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(InvestigationPage);
  });

  afterEach(() => http.verify());

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  async function boot(data: InvestigationResult = result()) {
    fixture.detectChanges();
    http.expectOne(BASE + 'options/').flush(options);
    await fixture.whenStable();
    const request = http.expectOne((req) => req.url === BASE && req.method === 'POST');
    expect(request.request.body).toEqual({ date_from: '2026-12-01', date_to: '2026-12-07' });
    request.flush(data);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('carga filtros, investiga con los valores por defecto y muestra indicadores, cronología, patrones y resumen', async () => {
    await boot();
    const page = text();
    expect(page).toContain('Investigación de eventos de seguridad');
    expect(page).toContain('Eventos encontrados');
    expect(page).toContain('Rechazados o fallidos');
    expect(page).toContain('Intentos de acceso rechazados repetidamente');
    expect(page).toContain('Atención media');
    expect(page).toContain('Se analizaron 4 eventos');
    expect(page).toContain('no pruebas de una infracción');
    const items = (fixture.nativeElement as HTMLElement).querySelectorAll('.event');
    expect(items.length).toBe(4);
    expect(items[0].textContent).toContain('Validación QR rechazada');
    expect(items[3].textContent).toContain('Puerta forzada');
  });

  it('muestra el estado vacío cuando no hay eventos', async () => {
    await boot(result({
      events: [], findings: [],
      summary: { ...result().summary, total_events: 0, by_source: [], by_result: [], has_sufficient_evidence: false,
                 findings_by_level: { high: 0, medium: 0, low: 0 }, text: 'No se encontraron eventos.' },
    }));
    expect(text()).toContain('No se encontraron eventos con estos filtros');
    expect(text()).toContain('Ningún patrón superó los umbrales');
  });

  it('muestra el error del backend y permite reintentar', async () => {
    fixture.detectChanges();
    http.expectOne(BASE + 'options/').flush(options);
    await fixture.whenStable();
    http.expectOne(BASE).flush({ error: { code: 'permission_denied', message: 'Sin permiso.' } }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).toContain('Sin permiso.');
    const retry = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) => b.textContent?.includes('Reintentar'))!;
    retry.click();
    http.expectOne(BASE).flush(result());
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).toContain('Eventos encontrados');
  });

  it('valida el rango de fechas antes de consultar', async () => {
    await boot();
    const page = fixture.componentInstance;
    page.setFilter('date_from', '2026-12-10');
    page.setFilter('date_to', '2026-12-01');
    await page.run();
    fixture.detectChanges();
    http.expectNone(BASE);
    expect(text()).toContain('La fecha final debe ser igual o posterior a la inicial.');
    page.setFilter('date_from', '2026-01-01');
    page.setFilter('date_to', '2026-12-01');
    await page.run();
    http.expectNone(BASE);
    expect(page.filterError()).toContain('92 días');
  });

  it('combina filtros y los limpia volviendo a los valores por defecto', async () => {
    await boot();
    const page = fixture.componentInstance;
    page.setFilter('person', '7');
    page.setFilter('unit', '3');
    const run = page.run();
    const request = http.expectOne(BASE);
    expect(request.request.body).toEqual({ date_from: '2026-12-01', date_to: '2026-12-07', person: 7, unit: 3 });
    request.flush(result());
    await run;
    const clear = page.clear();
    const cleared = http.expectOne(BASE);
    expect(cleared.request.body).toEqual({ date_from: '2026-12-01', date_to: '2026-12-07' });
    expect(page.filters()).toEqual({ date_from: '2026-12-01', date_to: '2026-12-07', person: null, unit: null });
    cleared.flush(result());
    await clear;
    expect(page.hasActiveFilters()).toBe(false);
  });

  it('oculta y muestra categorías de la cronología', async () => {
    await boot();
    const page = fixture.componentInstance;
    page.toggleCategory('access');
    fixture.detectChanges();
    expect(page.visibleEvents().map((event) => event.id)).toEqual(['incident:9']);
    page.toggleCategory('access');
    expect(page.visibleEvents().length).toBe(4);
  });

  it('abre el detalle de solo lectura del registro original y lo cierra con Escape', async () => {
    await boot();
    const page = fixture.componentInstance;
    const opening = page.openDetail(page.visibleEvents()[3]);
    const request = http.expectOne(BASE + 'events/incident/9/');
    expect(request.request.method).toBe('GET');
    request.flush({
      event: page.visibleEvents()[3], read_only: true,
      fields: [{ name: 'status', label: 'Status', value: 'Reportada' }, { name: 'resolved_at', label: 'Resolved at', value: null }],
    });
    await opening;
    fixture.detectChanges();
    expect(text()).toContain('solo lectura');
    expect(text()).toContain('incidents.Incident #9');
    expect(text()).toContain('Reportada');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(page.detail()).toBeNull();
  });

  it('una evidencia del hallazgo resalta su evento en la cronología', async () => {
    await boot();
    const page = fixture.componentInstance;
    page.toggleCategory('access');
    page.focusEvidence('qr:2');
    fixture.detectChanges();
    expect(page.isHidden('access')).toBe(false);
    expect(page.highlighted()).toBe('qr:2');
    expect((fixture.nativeElement as HTMLElement).querySelector('.event.highlight')?.id).toBe('cu40-event-qr-2');
  });
});

describe('CU40 integración con la navegación y la API', () => {
  it('registra la ruta protegida del paquete 8', () => {
    const shell = routes.find((route) => route.children?.some((child) => child.path === 'seguridad-inteligente/investigacion'));
    const route = shell!.children!.find((child) => child.path === 'seguridad-inteligente/investigacion')!;
    expect(route.canActivate?.length).toBe(1);
    expect(route.loadComponent).toBeDefined();
  });

  it('solo envía los filtros con valor', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { endpoint: (path: string) => '/api/v1' + path, config: () => ({ requestTimeoutMs: 12000 }) } },
      ],
    });
    const api = TestBed.inject(InvestigationApi);
    const http = TestBed.inject(HttpTestingController);
    api.investigate({ date_from: '', date_to: '2026-12-07', person: null, unit: 5 }).subscribe();
    expect(http.expectOne(BASE).request.body).toEqual({ date_to: '2026-12-07', unit: 5 });
    api.eventDetail('qr', '12').subscribe();
    expect(http.expectOne(BASE + 'events/qr/12/').request.method).toBe('GET');
    http.verify();
  });
});
