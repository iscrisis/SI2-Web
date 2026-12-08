import { describe, expect, it } from 'vitest';

import { SaaSCondominiumRegisterResponse } from '../../core/saas/saas.models';
import { onboardingPaymentPending, onboardingSuccessMessage } from './welcome.page';

function response(subscription: Partial<SaaSCondominiumRegisterResponse['subscription']>): SaaSCondominiumRegisterResponse {
  return {
    message: '',
    user: {},
    condominium: {},
    subscription: { id: 1, plan_name: 'Plan Profesional', status: 'TRIAL', days_left: 14, ...subscription },
    access: '',
    refresh: '',
  };
}

describe('Bienvenida: mensajes de alta según la respuesta del backend', () => {
  it('con pago pendiente no anuncia un pago exitoso', () => {
    const res = response({ payment_pending: true });

    expect(onboardingPaymentPending(res)).toBe(true);
    const message = onboardingSuccessMessage(res);
    expect(message).toContain('pendiente de confirmación');
    expect(message).toContain('Mi condominio');
    expect(message).not.toMatch(/activad|pagad|confirmada/i);
  });

  it('el período de prueba se presenta como prueba, no como pago', () => {
    const message = onboardingSuccessMessage(response({ payment_pending: false }));

    expect(message).toContain('período de prueba');
    expect(message).not.toMatch(/suscripción confirmada/i);
  });

  it('solo una suscripción ACTIVE devuelta por el backend se presenta como confirmada', () => {
    expect(onboardingSuccessMessage(response({ status: 'ACTIVE' }))).toContain('suscripción confirmada');
  });
});
