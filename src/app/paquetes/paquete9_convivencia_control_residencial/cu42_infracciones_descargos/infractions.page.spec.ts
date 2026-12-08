import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { routes } from '../../../app.routes';
import { AppConfigService } from '../../../core/api/app-config.service';
import { CaseDetailComponent } from './case-detail.component';
import { CaseFormComponent } from './case-form.component';
import { EvidencePickerComponent } from './evidence-picker.component';
import { CaseDetail, CaseList, CaseSummary, InfractionOptions } from './infractions.models';
import { InfractionsPage } from './infractions.page';

const BASE = '/api/v1/paquete9/cu42/';

const options = (permissions: Partial<InfractionOptions['permissions']> = {}): InfractionOptions => ({
  permissions: { report: true, manage: true, resolve: true, resident: false, ...permissions },
  statuses: [
    { value: 'REPORTED', label: 'Reportada' }, { value: 'VERIFIED', label: 'Verificada' }, { value: 'NOTIFIED', label: 'Notificada' },
    { value: 'IN_REVIEW', label: 'En revisión' }, { value: 'RESOLVED', label: 'Resuelta' }, { value: 'ARCHIVED', label: 'Archivada' },
  ],
  outcomes: [{ value: 'CONFIRMED', label: 'Infracción comprobada' }, { value: 'NOT_CONFIRMED', label: 'Infracción no comprobada' }],
  rules_summary: 'Art. 12: ruidos molestos.',
  units: [{ id: 1, code: 'A-101' }],
  residents: [{ id: 5, name: 'Ana Residente', unit_ids: [1] }],
  vehicles: [{ id: 7, plate: 'ABC123', unit_id: 1 }],
  limits: { max_file_mb: 10, extensions: ['pdf', 'jpg', 'png'] },
});

const summary = (overrides: Partial<CaseSummary> = {}): CaseSummary => ({
  id: 3, code: 'INF-00003', status: 'REPORTED', status_label: 'Reportada', occurred_at: '2026-12-08T02:00:00Z',
  reason: 'Ruidos molestos', unit: { id: 1, code: 'A-101' }, resident: { id: 5, name: 'Ana Residente' }, vehicle: null,
  reported_by: { id: 2, name: 'Guardia Uno' }, info_request: '', defense_deadline: null, outcome: '', outcome_label: '',
  evidence_count: 1, defense_count: 0, created_at: '2026-12-08T03:00:00Z', updated_at: '2026-12-08T03:00:00Z', ...overrides,
});

const detail = (overrides: Partial<CaseDetail> = {}): CaseDetail => ({
  ...summary(), description: 'Música a alto volumen después de las 23:00.', rule_reference: '', verification_notes: '',
  resolution: '', measures: '', decided_by: null, decided_at: null,
  evidences: [{ id: 9, kind: 'REPORT', kind_label: 'Evidencia del reporte', name: 'foto.jpg', size: 2048, sha256: 'a'.repeat(64),
    uploaded_by: { id: 2, name: 'Guardia Uno' }, uploaded_at: '2026-12-08T03:00:00Z', defense_id: null }],
  defenses: [],
  timeline: [{ id: 1, action: 'CU42_REPORTED', action_label: 'Infracción reportada', description: 'Se reportó una posible infracción.',
    actor: { id: 2, name: 'Guardia Uno' }, occurred_at: '2026-12-08T03:00:00Z', from_status: null, to_status: 'REPORTED' }],
  allowed_actions: ['edit', 'add_evidence', 'request_info', 'verify', 'archive'],
  ...overrides,
});

const counts = (partial: Partial<CaseList['counts']> = {}): CaseList['counts'] => ({
  REPORTED: 1, VERIFIED: 0, NOTIFIED: 0, IN_REVIEW: 0, RESOLVED: 0, ARCHIVED: 0, ...partial,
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

describe('CU42 Infracciones — bandeja', () => {
  let fixture: ComponentFixture<InfractionsPage>;
  let page: InfractionsPage;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [InfractionsPage], providers: providers() });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(InfractionsPage);
    page = fixture.componentInstance;
  });

  afterEach(() => http.verify());

  const one = (path: string): TestRequest => http.expectOne((r) => r.url === BASE + path);

  async function boot(opts = options(), list: CaseList = { results: [summary()], counts: counts() }) {
    fixture.detectChanges();
    one('options/').flush(opts);
    await fixture.whenStable();
    one('cases/').flush(list);
    await settle(fixture);
  }

  it('muestra el embudo de estados y la bandeja con aviso de que un reporte no es una infracción comprobada', async () => {
    await boot(options(), { results: [summary(), summary({ id: 4, code: 'INF-00004', status: 'NOTIFIED', status_label: 'Notificada',
      defense_deadline: '2020-01-01T00:00:00Z', info_request: '' })], counts: counts({ NOTIFIED: 1 }) });
    const content = text(fixture);
    expect(content).toContain('no genera multas automáticas');
    expect(content).toContain('INF-00003');
    expect(content).toContain('Ruidos molestos');
    expect(content).toContain('2 abiertos');
    expect(content).toContain('Plazo vencido');
  });

  it('filtra por estado y búsqueda', async () => {
    await boot();
    page.setStatus('IN_REVIEW');
    const request = one('cases/');
    expect(request.request.params.get('status')).toBe('IN_REVIEW');
    request.flush({ results: [], counts: counts() });
    await settle(fixture);
    expect(text(fixture)).toContain('No hay expedientes con esos filtros.');
  });

  it('residente sin expedientes ve el estado vacío y no puede reportar', async () => {
    await boot(options({ report: false, manage: false, resolve: false, resident: true }), { results: [], counts: counts({ REPORTED: 0 }) });
    expect(text(fixture)).toContain('No tienes expedientes notificados.');
    expect(text(fixture)).not.toContain('Reportar infracción');
  });

  it('error de carga con reintento', async () => {
    fixture.detectChanges();
    one('options/').flush({ detail: 'Selecciona un condominio activo.' }, { status: 403, statusText: 'Forbidden' });
    await settle(fixture);
    expect(text(fixture)).toContain('Selecciona un condominio activo.');
    expect(text(fixture)).toContain('Reintentar');
  });

  it('la ruta está protegida por permisos', () => {
    const route = routes.flatMap((r) => r.children ?? [r]).find((r) => r.path === 'convivencia/infracciones');
    expect(route?.canActivate?.length).toBe(1);
  });
});

describe('CU42 — registro de infracción', () => {
  let fixture: ComponentFixture<CaseFormComponent>;
  let form: CaseFormComponent;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [CaseFormComponent], providers: providers() });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CaseFormComponent);
    form = fixture.componentInstance;
    fixture.componentRef.setInput('options', options());
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('envía multipart con datos, responsable, vehículo y evidencias', async () => {
    expect(form.valid()).toBe(false);
    form.setUnit(1);
    expect(form.residentId()).toBe(5);
    form.vehicleId.set(7);
    form.reason.set('Ruidos molestos');
    form.description.set('Música a alto volumen después de las 23:00.');
    form.files.set([new File(['%PDF'], 'acta.pdf', { type: 'application/pdf' })]);
    let created: CaseDetail | undefined;
    form.created.subscribe((c) => (created = c));
    const saving = form.submit();
    const request = http.expectOne(BASE + 'cases/');
    const body = request.request.body as FormData;
    expect(body.get('unit_id')).toBe('1');
    expect(body.get('resident_id')).toBe('5');
    expect(body.get('vehicle_id')).toBe('7');
    expect((body.get('files') as File).name).toBe('acta.pdf');
    request.flush(detail());
    await saving;
    expect(created?.code).toBe('INF-00003');
  });

  it('muestra errores de validación del servidor por campo', async () => {
    form.setUnit(1);
    form.reason.set('Ruidos');
    form.description.set('Descripción suficientemente larga.');
    const saving = form.submit();
    http.expectOne(BASE + 'cases/').flush({ error: { code: 'validation_error', message: 'Revisa los campos indicados.',
      fields: { occurred_at: ['La fecha del hecho no puede ser futura.'] } } }, { status: 400, statusText: 'Bad Request' });
    await saving;
    await settle(fixture);
    expect(text(fixture)).toContain('La fecha del hecho no puede ser futura.');
  });
});

describe('CU42 — selector de evidencias', () => {
  it('rechaza formatos no permitidos y archivos grandes', () => {
    TestBed.configureTestingModule({ imports: [EvidencePickerComponent] });
    const fixture = TestBed.createComponent(EvidencePickerComponent);
    fixture.componentRef.setInput('extensions', ['pdf']);
    fixture.componentRef.setInput('maxMb', 1);
    const picker = fixture.componentInstance;
    const big = new File([new Uint8Array(2 * 1024 * 1024)], 'grande.pdf');
    const list = [new File(['x'], 'ok.pdf'), new File(['x'], 'virus.exe'), big];
    picker.add(list as unknown as FileList);
    expect(picker.files().map((f) => f.name)).toEqual(['ok.pdf']);
    expect(picker.rejected()).toContain('virus.exe: formato no permitido');
    expect(picker.rejected()).toContain('grande.pdf: supera 1 MB');
  });
});

describe('CU42 — expediente', () => {
  let fixture: ComponentFixture<CaseDetailComponent>;
  let view: CaseDetailComponent;
  let http: HttpTestingController;
  const messages: string[] = [];

  async function open(data: CaseDetail, opts = options()) {
    TestBed.configureTestingModule({ imports: [CaseDetailComponent], providers: providers() });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CaseDetailComponent);
    view = fixture.componentInstance;
    fixture.componentRef.setInput('caseId', data.id);
    fixture.componentRef.setInput('options', opts);
    view.changed.subscribe((m) => messages.push(m));
    fixture.detectChanges();
    http.expectOne(BASE + `cases/${data.id}/`).flush(data);
    await settle(fixture);
  }

  afterEach(() => http.verify());

  it('muestra estado, hechos, evidencias y cronología', async () => {
    await open(detail());
    const content = text(fixture);
    expect(content).toContain('INF-00003');
    expect(content).toContain('Música a alto volumen');
    expect(content).toContain('foto.jpg');
    expect(content).toContain('Infracción reportada');
    expect(content).toContain('Verificar');
    expect(content).toContain('Solicitar información');
  });

  it('solicita información y verifica contra el reglamento', async () => {
    await open(detail());
    view.open('request_info');
    view.text.set('Adjunta fotografías del hecho.');
    let acting = view.submit();
    const info = http.expectOne(BASE + 'cases/3/request-info/');
    expect(info.request.body).toEqual({ message: 'Adjunta fotografías del hecho.' });
    info.flush(detail({ info_request: 'Adjunta fotografías del hecho.' }));
    await acting;
    await settle(fixture);
    expect(text(fixture)).toContain('Información solicitada por la administración');

    view.open('verify');
    expect(view.residentId()).toBe(5);
    view.text.set('Art. 12 · Ruidos');
    expect(view.canSubmit()).toBe(true);
    acting = view.submit();
    const verify = http.expectOne(BASE + 'cases/3/verify/');
    expect(verify.request.body).toMatchObject({ rule_reference: 'Art. 12 · Ruidos', resident_id: 5, without_evidence: false });
    verify.flush(detail({ status: 'VERIFIED', status_label: 'Verificada', rule_reference: 'Art. 12 · Ruidos', allowed_actions: ['notify', 'archive'] }));
    await acting;
    await settle(fixture);
    expect(messages.at(-1)).toBe('Reporte verificado contra el reglamento.');
    expect(text(fixture)).toContain('Notificar al residente');
  });

  it('el residente presenta su descargo con documentación', async () => {
    await open(detail({ status: 'NOTIFIED', status_label: 'Notificada', allowed_actions: ['defend'], defense_deadline: '2099-01-01T00:00:00Z' }),
      options({ report: false, manage: false, resolve: false, resident: true }));
    expect(text(fixture)).toContain('Plazo para descargos');
    expect(text(fixture)).not.toContain('Verificar');
    view.open('defend');
    view.text.set('La reunión terminó a las 22:30, adjunto constancia.');
    view.files.set([new File(['%PDF'], 'constancia.pdf')]);
    const acting = view.submit();
    const request = http.expectOne(BASE + 'cases/3/defenses/');
    const body = request.request.body as FormData;
    expect(body.get('statement')).toBe('La reunión terminó a las 22:30, adjunto constancia.');
    expect((body.get('files') as File).name).toBe('constancia.pdf');
    request.flush(detail({ status: 'IN_REVIEW', status_label: 'En revisión', allowed_actions: ['defend'],
      defenses: [{ id: 1, statement: 'La reunión terminó a las 22:30, adjunto constancia.', author: { id: 8, name: 'Ana Residente' },
        submitted_at: '2026-12-08T10:00:00Z', resident: { id: 5, name: 'Ana Residente' } }] }));
    await acting;
    await settle(fixture);
    expect(text(fixture)).toContain('En revisión');
    expect(text(fixture)).toContain('Ana Residente');
  });

  it('la autoridad resuelve con fundamentación y queda la decisión', async () => {
    await open(detail({ status: 'IN_REVIEW', status_label: 'En revisión', allowed_actions: ['resolve', 'archive'] }));
    view.open('resolve');
    view.text.set('Corto');
    view.outcome.set('CONFIRMED');
    expect(view.canSubmit()).toBe(false);
    fixture.detectChanges();
    expect(text(fixture)).toContain('no genera multas ni cargos económicos');
    view.text.set('Se comprobó el ruido con el registro de portería.');
    view.secondary.set('Llamada de atención escrita');
    const acting = view.submit();
    const request = http.expectOne(BASE + 'cases/3/resolve/');
    expect(request.request.body).toEqual({ outcome: 'CONFIRMED', resolution: 'Se comprobó el ruido con el registro de portería.',
      measures: 'Llamada de atención escrita' });
    request.flush(detail({ status: 'RESOLVED', status_label: 'Resuelta', outcome: 'CONFIRMED', outcome_label: 'Infracción comprobada',
      resolution: 'Se comprobó el ruido con el registro de portería.', measures: 'Llamada de atención escrita',
      decided_by: { id: 1, name: 'Admin' }, decided_at: '2026-12-08T12:00:00Z', allowed_actions: [] }));
    await acting;
    await settle(fixture);
    expect(text(fixture)).toContain('Resolución');
    expect(text(fixture)).toContain('Medida: Llamada de atención escrita');
    expect(text(fixture)).not.toContain('Confirmar');
  });

  it('muestra el rechazo del servidor ante una transición inválida', async () => {
    await open(detail({ allowed_actions: ['archive'] }));
    view.open('archive');
    view.text.set('Reporte duplicado del expediente anterior.');
    const acting = view.submit();
    http.expectOne(BASE + 'cases/3/archive/').flush({ detail: 'El expediente ya está finalizado y no puede modificarse.' },
      { status: 409, statusText: 'Conflict' });
    await acting;
    await settle(fixture);
    expect(text(fixture)).toContain('El expediente ya está finalizado y no puede modificarse.');
  });
});
