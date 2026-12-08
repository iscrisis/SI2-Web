import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { routes } from '../../../app.routes';
import { AppConfigService } from '../../../core/api/app-config.service';
import { PetDetailComponent } from './pet-detail.component';
import { PetFormComponent } from './pet-form.component';
import { PetDetail, PetOptions, PetSummary, PetSummaryCounts } from './pets.models';
import { PetsPage } from './pets.page';

const BASE = '/api/v1/paquete9/cu43/';

const options = (permissions: Partial<PetOptions['permissions']> = {}): PetOptions => ({
  permissions: { manage: true, security: false, resident: false, ...permissions },
  species: [{ value: 'DOG', label: 'Perro' }, { value: 'CAT', label: 'Gato' }, { value: 'BIRD', label: 'Ave' }, { value: 'OTHER', label: 'Otra' }],
  statuses: [
    { value: 'PENDING', label: 'Pendiente de revisión' }, { value: 'OBSERVED', label: 'Con observaciones' },
    { value: 'APPROVED', label: 'Autorizada' }, { value: 'REJECTED', label: 'Rechazada' },
  ],
  requirements: [{ id: 4, name: 'Carnet de vacunas', description: '', species: 'DOG', species_label: 'Perro', is_active: true }],
  units: [{ id: 1, code: 'A-101' }, { id: 2, code: 'B-202' }],
  residents: [{ id: 5, name: 'Ana Residente', unit_ids: [1] }, { id: 6, name: 'Beto Inquilino', unit_ids: [2] }],
  limits: { max_file_mb: 10, extensions: ['pdf', 'png', 'jpg'] },
});

const summary = (overrides: Partial<PetSummary> = {}): PetSummary => ({
  id: 3, code: 'MAS-00003', name: 'Toby', species: 'DOG', species_label: 'Perro', breed: 'Beagle', features: 'Tricolor, collar rojo',
  status: 'PENDING', status_label: 'Pendiente de revisión', is_active: true, unit: { id: 1, code: 'A-101' },
  resident: { id: 5, name: 'Ana Residente' }, deactivated_at: null, created_at: '2026-12-08T03:00:00Z',
  updated_at: '2026-12-08T03:00:00Z', ...overrides,
});

const detail = (overrides: Partial<PetDetail> = {}): PetDetail => ({
  ...summary(), review_note: '', reviewed_by: null, reviewed_at: null, deactivation_reason: '', created_by: { id: 9, name: 'Ana Residente' },
  allowed_actions: ['edit', 'upload_document', 'review', 'request_correction', 'approve', 'reject', 'transfer', 'deactivate', 'link'],
  history: [{ id: 1, action: 'CU43_REGISTERED', action_label: 'Mascota registrada', description: 'Registro de Toby (Perro) en A-101.',
    actor: { id: 9, name: 'Ana Residente' }, occurred_at: '2026-12-08T03:00:00Z', from_status: null, to_status: 'PENDING' }],
  observations: [],
  documents: [{ id: 11, requirement_id: 4, type: 'Carnet de vacunas', name: 'carnet.pdf', size: 2048, sha256: 'a'.repeat(64),
    status: 'PENDING', status_label: 'Pendiente', is_current: true, review_note: '', reviewed_by: null, reviewed_at: null,
    uploaded_by: { id: 9, name: 'Ana Residente' }, uploaded_at: '2026-12-08T03:10:00Z' }],
  requirements: [{ id: 4, name: 'Carnet de vacunas', description: '', document_id: 11, status: 'PENDING' }],
  links: [],
  ...overrides,
});

const counts = (overrides: Partial<PetSummaryCounts> = {}): PetSummaryCounts => ({
  by_status: { PENDING: 1, OBSERVED: 0, APPROVED: 2, REJECTED: 0 }, active: 3, inactive: 1, documents_pending: 1, ...overrides,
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
const el = (fixture: ComponentFixture<unknown>) => fixture.nativeElement as HTMLElement;
const button = (fixture: ComponentFixture<unknown>, label: string) =>
  Array.from(el(fixture).querySelectorAll('button')).find((b) => b.textContent?.trim().includes(label)) as HTMLButtonElement;

describe('CU43 Mascotas — padrón', () => {
  let fixture: ComponentFixture<PetsPage>;
  let page: PetsPage;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [PetsPage], providers: providers() });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PetsPage);
    page = fixture.componentInstance;
  });

  afterEach(() => http.verify());

  const one = (path: string): TestRequest => http.expectOne((r) => r.url === BASE + path);

  async function boot(opts = options(), results: PetSummary[] = [summary()], c = counts()) {
    fixture.detectChanges();
    one('options/').flush(opts);
    await fixture.whenStable();
    one('pets/').flush({ results });
    one('summary/').flush(c);
    await settle(fixture);
  }

  it('muestra indicadores por estado y el padrón con unidad y responsable', async () => {
    await boot(options(), [summary(), summary({ id: 4, name: 'Michi', species: 'CAT', species_label: 'Gato', status: 'APPROVED',
      status_label: 'Autorizada', breed: '' })]);
    const content = text(fixture);
    expect(content).toContain('Pendiente de revisión');
    expect(content).toContain('De baja');
    expect(content).toContain('1 documento(s) pendiente(s) de revisión');
    expect(content).toContain('Toby');
    expect(content).toContain('Michi');
    expect(content).toContain('A-101');
    expect(content).toContain('Ana Residente');
    expect(button(fixture, 'Requisitos')).toBeTruthy();
  });

  it('filtra por estado, especie, unidad y búsqueda', async () => {
    await boot();
    page.setStatus('APPROVED');
    let req = one('pets/');
    expect(req.request.params.get('status')).toBe('APPROVED');
    req.flush({ results: [] });
    one('summary/').flush(counts());
    await settle(fixture);
    expect(text(fixture)).toContain('No hay mascotas con esos filtros.');

    page.setSpecies('CAT');
    req = one('pets/');
    expect(req.request.params.get('species')).toBe('CAT');
    req.flush({ results: [] });
    one('summary/').flush(counts());

    page.setUnit('2');
    req = one('pets/');
    expect(req.request.params.get('unit_id')).toBe('2');
    req.flush({ results: [] });
    one('summary/').flush(counts());
    await settle(fixture);

    page.clearFilters();
    req = one('pets/');
    expect(req.request.params.keys()).toEqual([]);
    req.flush({ results: [summary()] });
    one('summary/').flush(counts());
    await settle(fixture);
  });

  it('muestra estado vacío para un residente sin mascotas y oculta requisitos', async () => {
    await boot(options({ manage: false, resident: true }), [], counts({ active: 0, inactive: 0 }));
    expect(text(fixture)).toContain('Aún no registraste mascotas.');
    expect(button(fixture, 'Requisitos')).toBeUndefined();
    expect(button(fixture, 'Registrar mascota')).toBeTruthy();
  });

  it('seguridad tiene vista de solo lectura sin registrar', async () => {
    await boot(options({ manage: false, security: true }));
    expect(text(fixture)).toContain('Consulta operativa');
    expect(button(fixture, 'Registrar mascota')).toBeUndefined();
    expect(text(fixture)).not.toContain('documento(s) pendiente(s)');
  });

  it('muestra error con reintento si el catálogo falla', async () => {
    fixture.detectChanges();
    one('options/').flush({ error: { message: 'Selecciona un condominio activo.' } }, { status: 403, statusText: 'Forbidden' });
    await settle(fixture);
    expect(text(fixture)).toContain('Selecciona un condominio activo.');
    expect(button(fixture, 'Reintentar')).toBeTruthy();
  });

  it('la ruta del CU43 está protegida por permisos', () => {
    const shell = routes.find((r) => r.children?.some((c) => c.path === 'convivencia/mascotas'));
    const route = shell!.children!.find((c) => c.path === 'convivencia/mascotas')!;
    expect(route.canActivate?.length).toBe(1);
  });
});

describe('CU43 Mascotas — formulario', () => {
  let fixture: ComponentFixture<PetFormComponent>;
  let http: HttpTestingController;

  function create(opts = options()) {
    TestBed.configureTestingModule({ imports: [PetFormComponent], providers: providers() });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PetFormComponent);
    fixture.componentRef.setInput('options', opts);
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('valida campos obligatorios antes de enviar', async () => {
    create();
    await fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(text(fixture)).toContain('Elige la unidad.');
    expect(text(fixture)).toContain('Escribe el nombre.');
    expect(text(fixture)).toContain('Describe rasgos');
  });

  it('registra para un residente de la unidad y anuncia los documentos exigidos', async () => {
    create();
    const form = fixture.componentInstance;
    form.selectUnit('1');
    expect(form.residentId()).toBe(5);
    form.name.set('Toby');
    form.species.set('DOG');
    form.features.set('Tricolor');
    fixture.detectChanges();
    expect(text(fixture)).toContain('El reglamento pide: Carnet de vacunas');
    let saved: PetDetail | undefined;
    form.saved.subscribe((p) => (saved = p));
    const pending = form.submit();
    const req = http.expectOne(BASE + 'pets/');
    expect(req.request.body).toEqual({ name: 'Toby', species: 'DOG', breed: '', features: 'Tricolor', unit_id: 1, resident_id: 5 });
    req.flush(detail());
    await pending;
    expect(saved?.id).toBe(3);
  });

  it('muestra el conflicto de duplicado devuelto por el servidor', async () => {
    create(options({ manage: false, resident: true }));
    const form = fixture.componentInstance;
    form.selectUnit('1');
    form.name.set('Toby');
    form.species.set('CAT');
    form.features.set('Gris');
    fixture.detectChanges();
    expect(text(fixture)).toContain('no exige documentos');
    const pending = form.submit();
    const req = http.expectOne(BASE + 'pets/');
    expect(req.request.body.resident_id).toBeUndefined();
    req.flush({ error: { message: 'Ya existe una mascota activa llamada «Toby».' } }, { status: 409, statusText: 'Conflict' });
    await pending;
    fixture.detectChanges();
    expect(text(fixture)).toContain('Ya existe una mascota activa');
  });
});

describe('CU43 Mascotas — ficha', () => {
  let fixture: ComponentFixture<PetDetailComponent>;
  let comp: PetDetailComponent;
  let http: HttpTestingController;
  let changed: string[];

  async function open(d = detail(), opts = options()) {
    TestBed.configureTestingModule({ imports: [PetDetailComponent], providers: providers() });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PetDetailComponent);
    comp = fixture.componentInstance;
    changed = [];
    comp.changed.subscribe((m) => changed.push(m));
    fixture.componentRef.setInput('petId', d.id);
    fixture.componentRef.setInput('options', opts);
    fixture.detectChanges();
    http.expectOne(BASE + `pets/${d.id}/`).flush(d);
    await settle(fixture);
  }

  afterEach(() => http.verify());

  it('muestra ficha, documentos exigidos e historial', async () => {
    await open();
    const content = text(fixture);
    expect(content).toContain('Tricolor, collar rojo');
    expect(content).toContain('Carnet de vacunas');
    expect(content).toContain('Obligatorio');
    expect(content).toContain('carnet.pdf');
    expect(content).toContain('Mascota registrada');
  });

  it('el administrador aprueba u observa un documento con nota', async () => {
    await open();
    const doc = comp.detail()!.documents[0];
    await comp.review(doc, 'OBSERVED');
    expect(comp.error()).toContain('Escribe la observación');
    comp.note.set('Falta antirrábica');
    const pending = comp.review(doc, 'OBSERVED');
    const req = http.expectOne(BASE + 'pets/3/documents/11/review/');
    expect(req.request.body).toEqual({ decision: 'OBSERVED', note: 'Falta antirrábica' });
    req.flush(detail({ status: 'OBSERVED', status_label: 'Con observaciones', review_note: '',
      observations: [{ id: 2, action: 'CU43_DOCUMENT_OBSERVED', action_label: 'Documento observado', description: 'Carnet: Falta antirrábica',
        actor: { id: 1, name: 'Admin' }, occurred_at: '2026-12-08T04:00:00Z', from_status: 'PENDING', to_status: 'OBSERVED' }] }));
    await pending;
    await settle(fixture);
    expect(text(fixture)).toContain('Con observaciones');
    expect(text(fixture)).toContain('Observaciones y decisiones');
    expect(changed.length).toBe(1);
  });

  it('carga un documento obligatorio como multipart', async () => {
    await open(detail({ documents: [], requirements: [{ id: 4, name: 'Carnet de vacunas', description: '', document_id: null, status: 'MISSING' }] }));
    const file = new File(['%PDF'], 'carnet.pdf', { type: 'application/pdf' });
    const input = { files: [file], value: 'x' } as unknown as HTMLInputElement;
    const pending = comp.upload({ target: input } as unknown as Event, 4);
    const req = http.expectOne(BASE + 'pets/3/documents/');
    const body = req.request.body as FormData;
    expect(body.get('requirement_id')).toBe('4');
    expect((body.get('file') as File).name).toBe('carnet.pdf');
    req.flush(detail());
    await pending;
    expect(changed[0]).toContain('Documento cargado');
  });

  it('la baja exige motivo y confirmación', async () => {
    await open();
    comp.open('deactivate');
    comp.note.set('Mudanza');
    expect(comp.panelInvalid()).toBe(true);
    comp.confirm.set(true);
    expect(comp.panelInvalid()).toBe(false);
    const pending = comp.submitPanel();
    const req = http.expectOne(BASE + 'pets/3/deactivate/');
    expect(req.request.body).toEqual({ reason: 'Mudanza' });
    req.flush(detail({ is_active: false, deactivated_at: '2026-12-08T05:00:00Z', deactivation_reason: 'Mudanza', allowed_actions: [] }));
    await pending;
    await settle(fixture);
    expect(text(fixture)).toContain('Dada de baja');
  });

  it('cambio de unidad exige un responsable de esa unidad', async () => {
    await open();
    comp.open('transfer');
    comp.selectTransferUnit('2');
    expect(comp.residentId()).toBe(6);
    const pending = comp.submitPanel();
    const req = http.expectOne(BASE + 'pets/3/transfer/');
    expect(req.request.body).toEqual({ reason: '', unit_id: 2, resident_id: 6 });
    req.flush(detail({ unit: { id: 2, code: 'B-202' }, resident: { id: 6, name: 'Beto Inquilino' } }));
    await pending;
  });

  it('vincula con un expediente de CU42 y recarga la ficha si la acción falla', async () => {
    await open();
    comp.open('link');
    http.expectOne(BASE + 'pets/3/links/').flush({
      infraction_cases: [{ id: 8, code: 'INF-00008', title: 'Mascota sin correa', status_label: 'Reportada' }], incidents: [],
    });
    comp.linkTarget.set('case:8');
    const pending = comp.submitPanel();
    const req = http.expectOne((r) => r.url === BASE + 'pets/3/links/' && r.method === 'POST');
    expect(req.request.body).toEqual({ infraction_case_id: 8, note: '' });
    req.flush({ error: { message: 'Ese vínculo ya existe.' } }, { status: 409, statusText: 'Conflict' });
    await pending;
    expect(comp.error()).toContain('Ese vínculo ya existe.');
    http.expectOne(BASE + 'pets/3/').flush(detail());
  });

  it('seguridad no ve documentos ni acciones', async () => {
    await open(detail({ allowed_actions: [], documents: [], requirements: [] }), options({ manage: false, security: true }));
    expect(text(fixture)).not.toContain('Documentos');
    expect(el(fixture).querySelector('.actions')).toBeNull();
    expect(text(fixture)).toContain('Expedientes e incidencias vinculados');
  });
});
