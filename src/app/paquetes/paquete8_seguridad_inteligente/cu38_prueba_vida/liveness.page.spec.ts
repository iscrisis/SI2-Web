import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../../app.routes';
import { AppConfigService } from '../../../core/api/app-config.service';
import { AuthService } from '../../../core/auth/auth.service';
import { LivenessChallenge, LivenessOptions } from './liveness.models';
import { LivenessPage } from './liveness.page';

const BASE = '/api/v1/paquete8/cu38/';

const options = (overrides: Partial<LivenessOptions> = {}): LivenessOptions => ({
  residents: [{ id: 3, name: 'Ana Residente' }],
  engine: { available: true, model: 'insightface', version: 'buffalo_s' },
  ttl_seconds: 90, min_frames: 6, max_frames: 15,
  notice: 'Prueba de vida activa básica: dificulta el uso de una fotografía fija.',
  ...overrides,
});

const challenge = (overrides: Partial<LivenessChallenge> = {}): LivenessChallenge => ({
  id: 9, nonce: '11111111-2222-3333-4444-555555555555',
  resident: { id: 3, name: 'Ana Residente' }, operator: { id: 2, name: 'Guardia Uno' },
  sequence: ['CENTER', 'LEFT', 'RIGHT'], instructions: [],
  created_at: '2026-12-08T15:00:00Z', expires_at: '2026-12-08T15:01:30Z', completed_at: null,
  status: 'PENDING', status_label: 'Pendiente', reason: '', reason_message: '', frame_count: 0, metrics: {},
  identity: null, ...overrides,
});

const identity = (result: 'MATCH' | 'REVIEW' | 'NO_MATCH', human: boolean | null = null) => ({
  verification_id: 4, result, result_label: { MATCH: 'Coincide', REVIEW: 'En revisión', NO_MATCH: 'No coincide' }[result],
  similarity: 0.62, threshold: 0.45, human_confirmed: human, requires_operator: result !== 'NO_MATCH' && human === null,
});

describe('CU38 Prueba de vida activa básica', () => {
  let fixture: ComponentFixture<LivenessPage>;
  let page: LivenessPage;
  let http: HttpTestingController;
  const permissions = signal<string[]>(['validate_visits']);

  beforeEach(() => {
    permissions.set(['validate_visits']);
    TestBed.configureTestingModule({
      imports: [LivenessPage],
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { endpoint: (path: string) => '/api/v1' + path, config: () => ({ requestTimeoutMs: 12000 }) } },
        { provide: AuthService, useValue: { user: () => ({ is_superuser: false, role: { permissions: permissions() } }) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LivenessPage);
    page = fixture.componentInstance;
  });

  afterEach(() => http.verify());

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  async function settle() {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function boot(opts = options(), history: LivenessChallenge[] = []) {
    fixture.detectChanges();
    http.expectOne(BASE + 'options/').flush(opts);
    http.expectOne(BASE + 'challenges/').flush({ results: history });
    await settle();
  }

  /** Simula la cámara: jsdom no tiene getUserMedia ni canvas. */
  function fakeCamera() {
    page.cameraOn.set(true);
    vi.spyOn(page, 'wait').mockResolvedValue();
    let n = 0;
    return vi.spyOn(page, 'captureFrame').mockImplementation(() => `data:image/jpeg;base64,frame${n++}`);
  }

  async function runUntilVerify(start = challenge()) {
    page.residentId.set(3);
    const running = page.run();
    const startRequest = http.expectOne(BASE + 'challenges/');
    expect(startRequest.request.method).toBe('POST');
    expect(startRequest.request.body).toEqual({ resident_id: 3 });
    startRequest.flush(start);
    await vi.waitFor(() => expect(page.phase()).toBe('analyzing'));
    const verify = http.expectOne(BASE + `challenges/${start.id}/verify/`);
    return { running, verify };
  }

  it('muestra residentes, aviso de alcance básico, estado del motor e historial', async () => {
    await boot(options(), [challenge({ status: 'FAILED', status_label: 'No superada', reason_message: 'No se detectó el giro solicitado.' })]);
    const content = text();
    expect(content).toContain('Ana Residente');
    expect(content).toContain('Prueba de vida activa básica');
    expect(content).toContain('Motor InsightFace disponible');
    expect(content).toContain('No se detectó el giro solicitado.');
    expect(content).toContain('Mis intentos');
  });

  it('bloquea el inicio sin motor, sin residente o sin cámara', async () => {
    await boot(options({ engine: { available: false, model: 'insightface', version: '' } }));
    expect(text()).toContain('no está disponible');
    page.residentId.set(3);
    page.cameraOn.set(true);
    expect(page.canStart()).toBe(false);
  });

  it('guía la secuencia, envía las capturas con el nonce y muestra prueba superada con identidad', async () => {
    await boot();
    const capture = fakeCamera();
    const { running, verify } = await runUntilVerify();
    expect(capture).toHaveBeenCalledTimes(9);
    expect(page.stepState(0)).toBe('done');
    expect(verify.request.body.nonce).toBe('11111111-2222-3333-4444-555555555555');
    expect(verify.request.body.frames).toHaveLength(9);
    verify.flush(challenge({ status: 'PASSED', status_label: 'Superada', frame_count: 9, identity: identity('MATCH') }));
    await running;
    http.expectOne(BASE + 'challenges/').flush({ results: [] });
    await settle();
    expect(text()).toContain('Prueba de vida superada · identidad coincide');
    expect(text()).toContain('62%');

    const deciding = page.review(true);
    const review = http.expectOne(BASE + 'challenges/9/review/');
    expect(review.request.body).toEqual({ human_confirmed: true });
    review.flush(challenge({ status: 'PASSED', status_label: 'Superada', identity: identity('MATCH', true) }));
    await deciding;
    http.expectOne(BASE + 'challenges/').flush({ results: [] });
    await settle();
    expect(text()).toContain('Identidad confirmada por el operador');
  });

  it('muestra el motivo de rechazo y permite repetir con un nuevo desafío', async () => {
    await boot();
    fakeCamera();
    const { running, verify } = await runUntilVerify();
    verify.flush(challenge({ status: 'FAILED', status_label: 'No superada', reason: 'wrong_order',
      reason_message: 'Los movimientos no siguieron el orden solicitado.' }));
    await running;
    http.expectOne(BASE + 'challenges/').flush({ results: [] });
    await settle();
    expect(text()).toContain('Prueba de vida no superada');
    expect(text()).toContain('Los movimientos no siguieron el orden solicitado.');
    expect(text()).toContain('Repetir con un nuevo desafío');

    page.reset();
    const again = page.run();
    const second = http.expectOne(BASE + 'challenges/');
    expect(second.request.method).toBe('POST');
    second.flush(challenge({ id: 10, nonce: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', sequence: ['CENTER', 'RIGHT', 'LEFT'] }));
    await vi.waitFor(() => expect(page.phase()).toBe('analyzing'));
    const verify2 = http.expectOne(BASE + 'challenges/10/verify/');
    expect(verify2.request.body.nonce).toBe('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
    verify2.flush(challenge({ id: 10, status: 'PASSED', status_label: 'Superada', identity: identity('REVIEW') }));
    await again;
    http.expectOne(BASE + 'challenges/').flush({ results: [] });
    await settle();
    expect(text()).toContain('identidad en revisión');
  });

  it('informa errores del servidor (desafío vencido o reutilizado) sin mostrar resultado', async () => {
    await boot();
    fakeCamera();
    const { running, verify } = await runUntilVerify();
    verify.flush({ detail: 'El desafío ya fue utilizado.' }, { status: 409, statusText: 'Conflict' });
    await running;
    http.expectOne(BASE + 'challenges/').flush({ results: [] });
    await settle();
    expect(page.phase()).toBe('idle');
    expect(page.outcome()).toBeNull();
    expect(text()).toContain('El desafío ya fue utilizado.');
  });

  it('el historial indica "Todos" para administración y la ruta está protegida por permisos', async () => {
    permissions.set(['manage_settings']);
    await boot();
    expect(text()).toContain('Todos');
    const route = routes.flatMap((r) => r.children ?? [r]).find((r) => r.path === 'seguridad-inteligente/prueba-vida');
    expect(route?.canActivate?.length).toBe(1);
  });
});
