import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { apiErrorMessage } from '../../../../core/api-error';
import { AppConfigService } from '../../../../core/api/app-config.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { AuthShellComponent } from '../../../../shared/layout/auth-shell.component';
import { AlertComponent } from '../../../../shared/ui/alert.component';
import { ButtonComponent } from '../../../../shared/ui/button.component';
import { FieldComponent } from '../../../../shared/ui/field.component';

@Component({
  selector: 'taji-login-page',
  imports: [ReactiveFormsModule, RouterLink, AuthShellComponent, AlertComponent, ButtonComponent, FieldComponent],
  template: `
    <taji-auth-shell>
      <div class="auth-heading">
        <span class="kicker">Bienvenido de vuelta</span>
        <h2>Inicia sesión en Taji</h2>
        <p>Accede a tu comunidad con tus credenciales.</p>
      </div>
      <form class="auth-form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        @if (pendingMessage) {
          <div class="pending-notice" role="status">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="pending-svg" aria-hidden="true">
              <circle cx="12" cy="12" r="10"></circle>
              <polyline points="12 6 12 12 16 14"></polyline>
            </svg>
            <span>{{ pendingMessage }}</span>
          </div>
        }
        <taji-alert [message]="errorMessage" />
        <taji-field label="Correo electrónico" type="email" icon="mail" placeholder="tu@correo.com" autocomplete="email" formControlName="email" [error]="fieldError('email')" />
        <div>
          <taji-field label="Contraseña" type="password" icon="lock" placeholder="Tu contraseña" autocomplete="current-password" formControlName="password" [error]="fieldError('password')" />
          <div class="form-action"><a routerLink="/olvide-contrasena">¿Olvidaste tu contraseña?</a></div>
        </div>
        <taji-button type="submit" [loading]="loading">Ingresar a Taji</taji-button>
      </form>
      <p class="auth-switch">¿Eres residente y aún no tienes acceso? Solicita el registro al administrador de tu condominio para recibir tu invitación por correo.</p>

      <div class="saas-prompt-box">
        <span>¿Eres Administrador o deseas registrar tu Condominio?</span>
        <a routerLink="/welcome" class="saas-link">Registra tu comunidad en Taji SaaS (14 días gratis)</a>
      </div>

      <div class="apk-download-box">
        <a [href]="apkDownloadUrl" target="_blank" rel="noopener noreferrer" class="apk-download-btn" title="Descargar APK para Android">
          <span class="apk-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="5" y="2" width="14" height="20" rx="2" ry="2"/>
              <line x1="12" y1="18" x2="12.01" y2="18"/>
            </svg>
          </span>
          <div class="apk-text">
            <strong>Descargar App Móvil</strong>
            <small>Android APK v1.0 • Servidor Taji Conectado</small>
          </div>
          <span class="apk-arrow" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="7 10 12 15 17 10"/>
              <line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
          </span>
        </a>
      </div>
    </taji-auth-shell>
  `,
  styles: [`
    .pending-notice {
      display: flex;
      align-items: flex-start;
      gap: 0.6rem;
      padding: 0.85rem 1rem;
      margin-bottom: 1rem;
      border-radius: 0.75rem;
      background: #fef9e7;
      color: #7d5800;
      font-size: 0.78rem;
      font-weight: 600;
      line-height: 1.5;
      border: 1px solid #f5e0a0;
    }
    .pending-svg {
      flex-shrink: 0;
      margin-top: 0.1rem;
    }
    .saas-prompt-box {
      margin-top: 1rem;
      padding: 0.85rem 1rem;
      border-radius: 0.85rem;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      display: flex;
      flex-direction: column;
      gap: 0.3rem;
      text-align: center;
      font-size: 0.78rem;
      color: #1e3a8a;
    }
    .saas-link {
      color: #2563eb;
      font-weight: 700;
      text-decoration: underline;
    }
    .apk-download-box {
      margin-top: 1.25rem;
      padding-top: 1rem;
      border-top: 1px solid #e5e7eb;
    }
    .apk-download-btn {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.65rem 0.9rem;
      background: #f0fdf4;
      border: 1px solid #86efac;
      border-radius: 0.75rem;
      text-decoration: none;
      color: #166534;
      transition: all 0.2s ease;
    }
    .apk-download-btn:hover {
      background: #dcfce7;
      border-color: #4ade80;
      transform: translateY(-1px);
    }
    .apk-icon {
      font-size: 1.3rem;
    }
    .apk-text {
      display: flex;
      flex-direction: column;
      flex: 1;
      text-align: left;
    }
    .apk-text strong {
      font-size: 0.82rem;
      font-weight: 700;
      color: #14532d;
    }
    .apk-text small {
      font-size: 0.70rem;
      color: #15803d;
    }
    .apk-arrow {
      font-size: 1rem;
      font-weight: bold;
      color: #15803d;
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage {
  private readonly fb = inject(FormBuilder);
  private readonly appConfig = inject(AppConfigService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly changeDetector = inject(ChangeDetectorRef);

  get apkDownloadUrl(): string {
    const baseUrl = this.appConfig.config().apiBaseUrl;
    return baseUrl ? this.appConfig.endpoint('/download/apk/') : '/api/v1/download/apk/';
  }
  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });
  loading = false;
  submitted = false;
  errorMessage = '';
  pendingMessage = '';

  constructor() {
    const nav = this.router.getCurrentNavigation();
    if (nav?.extras?.state?.['pendingApproval']) {
      this.pendingMessage = 'Tu cuenta fue creada. Un Administrador revisará tu solicitud y te notificará cuando esté aprobada.';
    }
  }

  fieldError(name: 'email' | 'password'): string {
    const control = this.form.controls[name];
    if (!(control.touched || this.submitted) || !control.errors) return '';
    if (control.errors['required']) return name === 'email' ? 'Ingresa tu correo.' : 'Ingresa tu contraseña.';
    return 'Ingresa un correo válido.';
  }

  submit(): void {
    this.submitted = true;
    this.errorMessage = '';
    this.pendingMessage = '';
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.loading = true;
    const { email, password } = this.form.getRawValue();
    this.auth.login(email, password).subscribe({
      next: (response) => {
        if (!response.user.is_approved) {
          this.auth.clearSession();
          this.pendingMessage = 'Tu cuenta aún está pendiente de aprobación. Contacta al Administrador.';
          this.loading = false;
          this.changeDetector.markForCheck();
          return;
        }
        void this.router.navigateByUrl('/inicio');
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(error, 'Correo o contraseña incorrectos.');
        this.loading = false;
        this.changeDetector.markForCheck();
      },
    });
  }
}
