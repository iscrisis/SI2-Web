import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { apiErrorMessage } from '../../../core/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { IconComponent } from '../../../shared/ui/icon.component';
import { LivenessApi } from './liveness.api';
import { Direction, LivenessChallenge, LivenessOptions } from './liveness.models';

type Phase = 'idle' | 'starting' | 'capturing' | 'analyzing' | 'result';

export const FRAMES_PER_STEP = 3;
const STEP_DELAY_MS = 1400;     // tiempo para adoptar la posición
const FRAME_INTERVAL_MS = 220;  // separación entre capturas de un mismo paso
const CAPTURE_WIDTH = 480;

export const STEP_META: Record<Direction, { title: string; hint: string; icon: string }> = {
  CENTER: { title: 'Mira al frente', hint: 'Centra el rostro en el óvalo y mantente quieto.', icon: 'scan-face' },
  LEFT: { title: 'Gira hacia tu izquierda', hint: 'Gira la cabeza despacio, sin salir del cuadro.', icon: 'chevron-left' },
  RIGHT: { title: 'Gira hacia tu derecha', hint: 'Gira la cabeza despacio, sin salir del cuadro.', icon: 'chevron-right' },
};

@Component({
  selector: 'taji-cu38-liveness',
  imports: [IconComponent],
  templateUrl: './liveness.page.html',
  styleUrl: './liveness.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LivenessPage implements OnInit, OnDestroy {
  private readonly api = inject(LivenessApi);
  private readonly auth = inject(AuthService);
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private stream: MediaStream | null = null;
  private destroyed = false;

  readonly stepMeta = STEP_META;
  readonly options = signal<LivenessOptions | null>(null);
  readonly optionsError = signal<string | null>(null);
  readonly residentId = signal<number | null>(null);
  readonly cameraOn = signal(false);
  readonly cameraError = signal<string | null>(null);
  readonly phase = signal<Phase>('idle');
  readonly challenge = signal<LivenessChallenge | null>(null);
  readonly stepIndex = signal(0);
  readonly framesCaptured = signal(0);
  readonly error = signal<string | null>(null);
  readonly reviewing = signal(false);
  readonly history = signal<LivenessChallenge[]>([]);

  readonly totalFrames = computed(() => (this.challenge()?.sequence.length ?? 3) * FRAMES_PER_STEP);
  readonly currentStep = computed<Direction | null>(() => this.challenge()?.sequence[this.stepIndex()] ?? null);
  readonly seesAll = computed(() => {
    const user = this.auth.user();
    return !!user && (user.is_superuser || (user.role?.permissions ?? []).includes('manage_settings'));
  });
  readonly canStart = computed(() =>
    !!this.residentId() && this.cameraOn() && !!this.options()?.engine.available
    && (this.phase() === 'idle' || this.phase() === 'result'));
  readonly outcome = computed(() => {
    const result = this.challenge();
    if (!result || this.phase() !== 'result') return null;
    if (result.status !== 'PASSED') {
      return { tone: 'fail', icon: 'x-circle', title: 'Prueba de vida no superada', detail: result.reason_message };
    }
    const identity = result.identity;
    if (!identity) return { tone: 'fail', icon: 'x-circle', title: 'Sin resultado de identidad', detail: '' };
    if (identity.result === 'NO_MATCH') {
      return { tone: 'fail', icon: 'x-circle', title: 'Prueba de vida superada · identidad no coincide',
        detail: 'El rostro no coincide con la referencia biométrica del residente.' };
    }
    if (identity.human_confirmed === true) {
      return { tone: 'ok', icon: 'check-circle', title: 'Identidad confirmada por el operador', detail: '' };
    }
    if (identity.human_confirmed === false) {
      return { tone: 'fail', icon: 'x-circle', title: 'Identidad rechazada por el operador', detail: '' };
    }
    return identity.result === 'MATCH'
      ? { tone: 'ok', icon: 'check-circle', title: 'Prueba de vida superada · identidad coincide',
          detail: 'Confirma la identidad para completar la verificación.' }
      : { tone: 'warn', icon: 'alert-triangle', title: 'Prueba de vida superada · identidad en revisión',
          detail: 'La similitud está en la zona de revisión: decide como operador.' };
  });

  ngOnInit(): void {
    void this.loadOptions();
    void this.loadHistory();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopCamera();
  }

  async loadOptions(): Promise<void> {
    this.optionsError.set(null);
    try {
      this.options.set(await firstValueFrom(this.api.options()));
    } catch (error) {
      this.optionsError.set(apiErrorMessage(error, 'No se pudo cargar la verificación facial.'));
    }
  }

  async loadHistory(): Promise<void> {
    try {
      this.history.set((await firstValueFrom(this.api.history())).results);
    } catch {
      this.history.set([]);
    }
  }

  async startCamera(): Promise<void> {
    this.cameraError.set(null);
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false,
      });
      const element = this.video()?.nativeElement;
      if (element) {
        element.srcObject = this.stream;
        await element.play().catch(() => undefined);
      }
      this.cameraOn.set(true);
    } catch {
      this.cameraError.set('No se pudo acceder a la cámara. Revisa el permiso del navegador y que no esté en uso.');
    }
  }

  stopCamera(): void {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.cameraOn.set(false);
  }

  /** Captura un cuadro sin espejar (la vista previa se espeja solo con CSS). */
  captureFrame(): string {
    const element = this.video()?.nativeElement;
    if (!element || !element.videoWidth) throw new Error('La cámara no está lista.');
    const canvas = document.createElement('canvas');
    canvas.width = CAPTURE_WIDTH;
    canvas.height = Math.round((element.videoHeight / element.videoWidth) * CAPTURE_WIDTH);
    canvas.getContext('2d')!.drawImage(element, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  }

  wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async run(): Promise<void> {
    const residentId = this.residentId();
    if (!residentId || !this.canStart()) return;
    this.error.set(null);
    this.phase.set('starting');
    let challenge: LivenessChallenge;
    try {
      challenge = await firstValueFrom(this.api.start(residentId));
    } catch (error) {
      this.phase.set('idle');
      this.error.set(apiErrorMessage(error, 'No se pudo iniciar el desafío.'));
      return;
    }
    this.challenge.set(challenge);
    this.framesCaptured.set(0);
    this.phase.set('capturing');

    const frames: string[] = [];
    try {
      for (let index = 0; index < challenge.sequence.length; index++) {
        this.stepIndex.set(index);
        await this.wait(STEP_DELAY_MS);
        for (let shot = 0; shot < FRAMES_PER_STEP; shot++) {
          if (this.destroyed) return;
          frames.push(this.captureFrame());
          this.framesCaptured.set(frames.length);
          await this.wait(FRAME_INTERVAL_MS);
        }
      }
    } catch (error) {
      this.phase.set('idle');
      this.error.set(error instanceof Error ? error.message : 'No se pudieron tomar las capturas.');
      return;
    }

    this.phase.set('analyzing');
    try {
      this.challenge.set(await firstValueFrom(this.api.verify(challenge.id, challenge.nonce ?? '', frames)));
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'No se pudo verificar el desafío.'));
      this.challenge.set(null);
      this.phase.set('idle');
      void this.loadHistory();
      return;
    }
    this.phase.set('result');
    void this.loadHistory();
  }

  async review(confirmed: boolean): Promise<void> {
    const challenge = this.challenge();
    if (!challenge) return;
    this.reviewing.set(true);
    try {
      this.challenge.set(await firstValueFrom(this.api.review(challenge.id, confirmed)));
      void this.loadHistory();
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'No se pudo registrar la decisión.'));
    } finally {
      this.reviewing.set(false);
    }
  }

  reset(): void {
    this.challenge.set(null);
    this.phase.set('idle');
    this.error.set(null);
    this.stepIndex.set(0);
    this.framesCaptured.set(0);
  }

  stepState(index: number): 'done' | 'active' | 'pending' {
    const phase = this.phase();
    if (phase === 'analyzing' || phase === 'result') return 'done';
    if (phase !== 'capturing') return 'pending';
    if (index < this.stepIndex()) return 'done';
    return index === this.stepIndex() ? 'active' : 'pending';
  }

  dateTime(value: string | null): string {
    if (!value) return '—';
    return new Intl.DateTimeFormat('es-BO', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
      .format(new Date(value));
  }

  percent(value: number | null | undefined): string {
    return value === null || value === undefined ? '—' : `${Math.round(value * 100)}%`;
  }
}
