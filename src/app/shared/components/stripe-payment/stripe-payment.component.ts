import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, from, timeout } from 'rxjs';
import { loadStripe } from '@stripe/stripe-js/pure';
import type { Stripe, StripeElements, StripePaymentElement } from '@stripe/stripe-js';

import { SaasService } from '../../../core/saas/saas.service';
import { SaaSPayment, StripeIntentResponse } from '../../../core/saas/saas.models';
import { AlertComponent } from '../../ui/alert.component';

@Component({
  selector: 'app-stripe-payment',
  standalone: true,
  // `DecimalPipe` para formatear el importe y `AlertComponent` para el error,
  // en vez de reimplementar ambos dentro de este componente.
  imports: [CommonModule, FormsModule, AlertComponent],
  templateUrl: './stripe-payment.component.html',
  styleUrl: './stripe-payment.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StripePaymentComponent implements OnInit, OnDestroy {
  readonly planId = input.required<number>();
  readonly condominiumId = input<number | undefined>(undefined);
  readonly amount = input<number | string>(0);
  readonly planName = input<string>('Plan de Suscripción');

  readonly paid = output<SaaSPayment>();
  readonly canceled = output<void>();

  private readonly saasService = inject(SaasService);

  @ViewChild('elementHost') private host?: ElementRef<HTMLDivElement>;

  readonly enabled = signal(true);
  readonly ready = signal(false);
  readonly busy = signal(false);
  readonly approved = signal(false);
  /** Stripe aceptó la tarjeta pero el backend todavía no confirmó el pago. */
  readonly pendingConfirmation = signal(false);
  readonly isSandbox = signal(true);
  readonly error = signal('');
  readonly status = signal('');

  // Virtual test card properties
  readonly cardNumber = signal('4242 •••• •••• 4242');
  readonly cardHolder = signal('ADMINISTRADOR CONDOMINIO');
  readonly cardExpiry = signal('12/28');
  readonly selectedBrand = signal('VISA');
  readonly selectedCardType = signal('visa_ok');

  private stripe: Stripe | null = null;
  private elements?: StripeElements;
  private element?: StripePaymentElement;
  private paymentId?: number;
  private destroyed = false;
  private timer?: ReturnType<typeof setTimeout>;

  ngOnInit(): void {
    void this.prepare();
  }

  changeTestCard(val: string): void {
    this.selectedCardType.set(val);
    if (val === 'visa_ok') {
      this.cardNumber.set('4242 •••• •••• 4242');
      this.selectedBrand.set('VISA');
    } else {
      this.cardNumber.set('5555 •••• •••• 4444');
      this.selectedBrand.set('MASTERCARD');
    }
  }

  async prepare(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');

    try {
      const intent: StripeIntentResponse = await firstValueFrom(
        this.saasService.createIntent(this.planId(), this.condominiumId()).pipe(timeout(25000)),
      );
      if (this.destroyed) return;

      this.paymentId = intent.payment_id;
      const pubKey = (intent.publishable_key || '').trim();
      const isRealKey = pubKey.startsWith('pk_test_') || pubKey.startsWith('pk_live_');
      const isSandboxMode = intent.sandbox === true || !isRealKey;

      this.isSandbox.set(isSandboxMode);

      if (isSandboxMode) {
        this.ready.set(true);
      } else {
        this.stripe = await firstValueFrom(from(loadStripe(pubKey)).pipe(timeout(20000)));
        if (this.destroyed) return;
        if (!this.stripe || !this.host || !intent.client_secret) {
          throw new Error('Stripe JS init error');
        }

        this.elements = this.stripe.elements({
          clientSecret: intent.client_secret,
          appearance: {
            theme: 'night',
            variables: {
              colorPrimary: '#6366f1',
              colorBackground: '#1e293b',
              colorText: '#f8fafc',
              borderRadius: '12px',
            },
          },
        });
        this.element = this.elements.create('payment');
        this.element.mount(this.host.nativeElement);
        this.ready.set(true);
      }
    } catch {
      if (!this.destroyed) {
        this.isSandbox.set(true);
        this.ready.set(true);
      }
    } finally {
      if (!this.destroyed) {
        this.busy.set(false);
      }
    }
  }

  async paySandbox(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.status.set('Confirmando transacción simulada con Stripe...');

    try {
      const payment = await firstValueFrom(
        this.saasService
          .confirmSandbox(this.paymentId, this.planId(), this.condominiumId())
          .pipe(timeout(15000)),
      );
      if (this.destroyed) return;
      this.acceptBackendPayment(payment);
    } catch (e: any) {
      // Sin respaldo local: si el backend no confirmó el pago, no hay pago.
      if (!this.destroyed) {
        this.status.set('');
        this.error.set(paymentErrorMessage(e));
      }
    } finally {
      if (!this.destroyed) {
        this.busy.set(false);
      }
    }
  }

  async payRealStripe(): Promise<void> {
    if (this.busy() || !this.stripe || !this.elements) return;
    this.busy.set(true);
    this.error.set('');

    try {
      const result = await this.stripe.confirmPayment({
        elements: this.elements,
        confirmParams: { return_url: window.location.href },
        redirect: 'if_required',
      });
      if (this.destroyed) return;
      if (result.error) {
        this.error.set(result.error.message || 'No se pudo procesar la tarjeta.');
        return;
      }
      // Stripe aceptó la tarjeta, pero el pago solo cuenta cuando el backend
      // lo confirma (webhook firmado). Se consulta el historial del backend.
      this.status.set('Pago enviado. Esperando la confirmación de Stripe...');
      const confirmed = await this.waitForBackendConfirmation();
      if (this.destroyed) return;
      if (confirmed) {
        this.acceptBackendPayment(confirmed);
      } else {
        this.pendingConfirmation.set(true);
        this.status.set('');
      }
    } catch {
      if (!this.destroyed) {
        this.error.set('No se pudo procesar el pago con Stripe.');
      }
    } finally {
      if (!this.destroyed) {
        this.busy.set(false);
      }
    }
  }

  /** Solo un pago APROBADO por el backend activa el estado de éxito. */
  private acceptBackendPayment(payment: SaaSPayment): void {
    if (payment?.status === 'APROBADO') {
      this.approved.set(true);
      this.pendingConfirmation.set(false);
      this.status.set('');
      this.paid.emit(payment);
      return;
    }
    this.pendingConfirmation.set(true);
    this.status.set('');
  }

  private async waitForBackendConfirmation(attempts = 5, delayMs = 2000): Promise<SaaSPayment | null> {
    for (let attempt = 0; attempt < attempts && !this.destroyed; attempt += 1) {
      try {
        const payments = await firstValueFrom(this.saasService.getPayments().pipe(timeout(10000)));
        const match = (payments || []).find((item) => item.id === this.paymentId);
        if (match?.status === 'APROBADO') return match;
      } catch {
        // Se reintenta; un fallo de red no convierte el pago en aprobado.
      }
      await new Promise((resolve) => {
        this.timer = setTimeout(resolve, delayMs);
      });
    }
    return null;
  }

  cancel(): void {
    this.canceled.emit();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    clearTimeout(this.timer);
    this.element?.destroy();
  }
}

function paymentErrorMessage(error: any): string {
  const status = error?.status;
  const backendMessage = error?.error?.error?.message;
  if (status === 401) return 'Inicia sesión como administrador del condominio para realizar el pago.';
  if (status === 403) return backendMessage || 'No tienes permiso para pagar la suscripción de este condominio.';
  return backendMessage || 'No se pudo confirmar el pago. No se realizó ningún cargo; intenta nuevamente.';
}
