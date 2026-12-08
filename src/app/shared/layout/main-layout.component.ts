import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';

import { AppConfigService } from '../../core/api/app-config.service';
import { AuthService } from '../../core/auth/auth.service';
import { IconComponent } from '../ui/icon.component';
import { LogoComponent } from '../ui/logo.component';
import { NotificationBellComponent } from '../../paquetes/paquete5_servicios_comunidad/cu28_comunicados_notificaciones/components/notification-bell.component';
import { AnnouncementPopupModalComponent } from '../../paquetes/paquete5_servicios_comunidad/cu28_comunicados_notificaciones/components/announcement-popup-modal.component';
import { NotificationModalService } from '../../paquetes/paquete5_servicios_comunidad/cu28_comunicados_notificaciones/services/notification-modal.service';
import { DASHBOARD_ROLES } from '../../paquetes/paquete5_servicios_comunidad/cu30_dashboard_reportes/operational-dashboard.api';

interface SubNavItem {
  label: string;
  icon: string;
  route?: string;
  permission?: string;
  permissions?: string[];
  roles?: string[];
  /**
   * Visible solo para superusuarios de la plataforma.
   *
   * Hace falta un flag propio porque `canAccess` trata un item sin permisos ni
   * roles como público, y `permission` no sirve: el superusuario pasa siempre y
   * un administrador de condominio con ese permiso tambien.
   */
  superuserOnly?: boolean;
  isAvailable: boolean;
}


interface PackageDropdown {
  id: string;
  title: string;
  icon: string;
  items: SubNavItem[];
}

@Component({
  selector: 'taji-main-layout',
  imports: [
    LogoComponent,
    IconComponent,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    NotificationBellComponent,
    AnnouncementPopupModalComponent,
  ],
  template: `
    <taji-announcement-popup-modal />

    <div class="app-shell">
      @if (isMobileMenuOpen()) {
        <div class="sidebar-backdrop" (click)="closeMobileMenu()" aria-hidden="true"></div>
      }

      <aside [class.is-mobile-open]="isMobileMenuOpen()">
        <div class="aside-header">
          <taji-logo />
          <button
            type="button"
            class="btn-close-drawer"
            (click)="closeMobileMenu()"
            aria-label="Cerrar menú"
          >
            <taji-icon name="x" [size]="18" />
          </button>
        </div>

        <nav aria-label="Navegación principal">
          <!-- Inicio directo -->
          <a routerLink="/inicio" routerLinkActive="active" class="nav-direct" (click)="closeMobileMenu()">
            <taji-icon name="home" [size]="18" />
            <span>Inicio</span>
          </a>

          <!-- Dropdowns por Paquete -->
          <div class="packages-list">
            @for (pkg of visiblePackages(); track pkg.id) {
              <div class="package-accordion" [class.is-expanded]="isExpanded(pkg.id)">
                <button
                  type="button"
                  class="package-trigger"
                  (click)="togglePackage(pkg.id)"
                  [attr.aria-expanded]="isExpanded(pkg.id)"
                >
                  <taji-icon [name]="pkg.icon" [size]="18" class="pkg-icon" />
                  <span class="pkg-title">{{ pkg.title }}</span>
                  @if (getActiveCount(pkg) > 0) {
                    <span class="active-badge">{{ getActiveCount(pkg) }}</span>
                  }
                  <taji-icon
                    name="chevron-down"
                    [size]="14"
                    class="chevron"
                    [class.rotated]="isExpanded(pkg.id)"
                  />
                </button>

                @if (isExpanded(pkg.id)) {
                  <div class="package-content" role="region">
                    @for (item of pkg.items; track item.label) {
                      @if (item.isAvailable && item.route) {
                        @if (canAccess(item)) {
                          <a
                            [routerLink]="item.route"
                            routerLinkActive="active"
                            class="sub-item"
                            (click)="closeMobileMenu()"
                          >
                            <taji-icon [name]="item.icon" [size]="15" />
                            <span>{{ item.label }}</span>
                          </a>
                        }
                      } @else {
                        <span class="sub-item disabled" aria-disabled="true">
                          <taji-icon [name]="item.icon" [size]="15" />
                          <span>{{ item.label }}</span>
                          <small class="pill-pronto">Pronto</small>
                        </span>
                      }
                    }
                  </div>
                }
              </div>
            }
          </div>
        </nav>

        <div class="aside-bottom">
          <a [href]="apkDownloadUrl" target="_blank" rel="noopener noreferrer" class="apk-aside-link" title="Descargar APK para Android">
            <taji-icon name="smartphone" [size]="16" />
            <span>App Móvil (APK v1.0)</span>
          </a>
          <button type="button" (click)="logout()">
            <taji-icon name="log-out" [size]="16" />
            <span>Cerrar sesión</span>
          </button>
          <div class="mini-profile">
            <span>{{ initials }}</span>
            <div>
              <b>{{ user()?.full_name || 'Admin Sistema' }}</b>
              <small>{{
                user()?.role?.name || (user()?.is_superuser ? 'Administrador' : 'Sin rol')
              }}</small>
            </div>
          </div>
        </div>
      </aside>

      <main>
        <header class="topbar">
          <div class="topbar-left">
            <button
              type="button"
              class="btn-menu-toggle"
              (click)="toggleMobileMenu()"
              [attr.aria-expanded]="isMobileMenuOpen()"
              aria-label="Abrir menú de navegación"
            >
              <taji-icon name="menu" [size]="20" />
            </button>
            <div class="topbar-titles">
              <span class="eyebrow">Panel personal</span>
              <h1>Hola, {{ user()?.first_name || 'Admin' }}</h1>
            </div>
          </div>
          <div class="topbar-right">
            <taji-notification-bell />
            <a
              routerLink="/mi-condominio"
              class="tenant-pill"
              title="Instancia Cloud Multi-Tenant SaaS · Clic para administrar suscripción y condominio"
            >
              <div class="tenant-icon-wrap">
                <taji-icon name="building" [size]="15" />
              </div>
              <div class="tenant-text">
                <span class="tenant-eyebrow">Condominio Activo</span>
                <strong class="tenant-name">{{ activeTenant()?.name || 'Condominio Taji' }}</strong>
              </div>
              <span class="saas-badge" title="Instancia Cloud Aislada · SLA 99.9%">
                <taji-icon name="sparkles" [size]="10" />
                <span>SaaS Pro</span>
              </span>
            </a>
            <span class="avatar" aria-label="Perfil">{{ initials }}</span>
          </div>
        </header>
        <div class="main-content">
          <router-outlet />
        </div>
      </main>
    </div>
  `,
  styleUrl: './main-layout.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainLayoutComponent implements OnInit {
  private readonly appConfig = inject(AppConfigService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notifService = inject(NotificationModalService);

  get apkDownloadUrl(): string {
    const baseUrl = this.appConfig.config().apiBaseUrl;
    return baseUrl ? this.appConfig.endpoint('/download/apk/') : '/api/v1/download/apk/';
  }

  readonly user = this.auth.user;
  readonly activeTenant = computed(() => this.user()?.active_tenant ?? null);
  readonly isMobileMenuOpen = signal<boolean>(false);

  constructor() {
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => {
        this.closeMobileMenu();
        this.notifService.checkPendingHighPriority();
      });
  }

  ngOnInit(): void {
    this.notifService.checkPendingHighPriority();
  }

  toggleMobileMenu(): void {
    this.isMobileMenuOpen.update((v) => !v);
  }

  closeMobileMenu(): void {
    this.isMobileMenuOpen.set(false);
  }

  // Estado de acordeón por paquete: Paquete 1 y Plataforma abiertos por
  // defecto, para que el administrador global vea de entrada la consola global.
  readonly expandedPackages = signal<Record<string, boolean>>({
    plataforma: true,
    paquete1: true,
    paquete2: false,
    paquete3: false,
    paquete4: false,
    paquete5: false,
  });

  readonly packages: PackageDropdown[] = [
    {
      id: 'plataforma',
      title: 'Plataforma',
      icon: 'landmark',
      items: [
        {
          label: 'Todos los condominios',
          icon: 'building',
          route: '/plataforma/condominios',
          superuserOnly: true,
          isAvailable: true,
        },
      ],
    },
    {
      id: 'paquete1',
      title: 'Usuarios y Condominio',
      icon: 'users',
      items: [
        {
          label: 'Roles y Permisos',
          icon: 'shield-check',
          route: '/roles-y-permisos',
          permission: 'manage_roles',
          isAvailable: true,
        },
        {
          label: 'Personal del Condominio',
          icon: 'badge-user',
          route: '/personal',
          permission: 'manage_staff',
          isAvailable: true,
        },
        {
          label: 'Mi Condominio & SaaS',
          icon: 'building',
          route: '/mi-condominio',
          permission: 'manage_settings',
          isAvailable: true,
        },
        {
          label: 'Sectores y Unidades',
          icon: 'layout-grid',
          route: '/sectores-unidades',
          permission: 'manage_units',
          isAvailable: true,
        },
        {
          label: 'Residentes y Copropietarios',
          icon: 'users',
          route: '/residentes-y-copropietarios',
          permission: 'manage_residents',
          isAvailable: true,
        },
        {
          label: 'Asignación de Unidades',
          icon: 'link',
          route: '/residentes-unidades',
          permission: 'manage_residents',
          isAvailable: true,
        },
      ],
    },
    {
      id: 'paquete2',
      title: 'Seguridad y Accesos',
      icon: 'shield',
      items: [
        {
          label: 'Visitantes y Autorizaciones',
          icon: 'user-check',
          route: '/visitantes',
          permissions: ['manage_visits', 'register_visits'],
          isAvailable: true,
        },
        {
          label: 'Pases QR de Visita',
          icon: 'qr-code',
          route: '/pases-qr',
          isAvailable: true,
        },
        {
          label: 'Historial de Escaneos QR',
          icon: 'history',
          route: '/historial-escaneos',
          permissions: ['validate_visits', 'manage_visits', 'register_entry_exit'],
          isAvailable: true,
        },
        {
          label: 'Control de Accesos',
          icon: 'door-open',
          route: '/control-accesos',
          permission: 'register_entry_exit',
          isAvailable: true,
        },
        {
          label: 'Turnos de seguridad',
          icon: 'clock',
          route: '/turnos-seguridad',
          roles: ['admin', 'administrador', 'directiva', 'directorio', 'seguridad', 'guardia', 'security'],
          permissions: ['manage_security_shifts', 'operate_security_shifts', 'view_security_shifts'],
          isAvailable: true,
        },
        {
          label: 'Visitas y personas dentro',
          route: '/visitas-dentro',
          permissions: ['manage_visits', 'register_visits', 'validate_visits', 'register_entry_exit'],
          icon: 'users',
          isAvailable: true,
        },
        {
          label: 'Novedades de turno',
          icon: 'file-text',
          route: '/novedades-turno',
          roles: ['admin', 'administrador', 'directiva', 'directorio', 'seguridad', 'guardia', 'security'],
          permissions: ['manage_security_shifts', 'operate_security_shifts', 'view_security_shifts'],
          isAvailable: true,
        },
        {
          label: 'Entrega y recepción',
          icon: 'clock',
          route: '/entregas-turno',
          roles: ['admin', 'administrador', 'directiva', 'directorio', 'seguridad', 'guardia', 'security'],
          permissions: ['manage_security_shifts', 'operate_security_shifts', 'view_security_shifts'],
          isAvailable: true,
        },
        {
          label: 'Auditoría y Bitácora',
          icon: 'file-text',
          route: '/auditoria',
          permission: 'manage_roles',
          isAvailable: true,
        },
      ],
    },
    {
      id: 'paquete3',
      title: 'Incidencias e IA',
      icon: 'sparkles',
      items: [
        {
          label: 'Reconocimiento por cámara',
          icon: 'scan-face',
          route: '/reconocimiento-camara',
          permission: 'validate_visits',
          isAvailable: true,
        },
        {
          label: 'Reconocimiento Facial',
          icon: 'scan-face',
          route: '/verificacion-facial',
          isAvailable: true,
        },
        {
          label: 'Reportar Incidencia',
          icon: 'alert-triangle',
          route: '/reportar-incidencia',
          permissions: ['report_incidents', 'manage_incidents'],
          isAvailable: true,
        },
        {
          label: 'Seguimiento y Ciclo',
          icon: 'git-branch',
          route: '/incidencias',
          isAvailable: true,
        },
        {
          label: 'Clasificación con IA',
          icon: 'sparkles',
          route: '/analisis-incidencias',
          isAvailable: true,
        },
        { label: 'Catálogos de incidencias', icon: 'list', route: '/catalogos-incidencias', isAvailable: true, superuserOnly: true },
      ],
    },
    {
      id: 'paquete7',
      title: 'Operaciones',
      icon: 'file-text',
      items: [
        { label: 'Garantías', icon: 'file-text', route: '/operaciones/garantias', permission: 'manage_settings', isAvailable: true },
        { label: 'Cotizaciones', icon: 'file-text', route: '/operaciones/cotizaciones', permission: 'manage_settings', isAvailable: true },
        { label: 'Inspecciones', icon: 'search', route: '/operaciones/inspecciones', permission: 'manage_settings', isAvailable: true },
      ],
    },
    {
      id: 'paquete4',
      title: 'Activos y Mantenimiento',
      icon: 'boxes',
      items: [
        {
          label: 'Inventario de Activos',
          icon: 'boxes',
          route: '/activos',
          permissions: ['manage_assets', 'manage_maintenance', 'view_general_status', 'maintain_assets'],
          isAvailable: true,
        },
        {
          label: 'Identificación QR',
          icon: 'search',
          route: '/identificar-activo-qr',
          permissions: ['manage_maintenance', 'manage_assets', 'view_general_status', 'maintain_assets'],
          isAvailable: true,
        },
        {
          label: 'Órdenes de Trabajo',
          icon: 'wrench',
          route: '/mantenimiento',
          permissions: ['manage_maintenance', 'view_assigned_work_orders', 'update_work_order_status', 'attach_work_evidence', 'maintain_assets', 'access_assigned_external_orders'],
          isAvailable: true,
        },
      ],
    },
    {
      id: 'paquete5',
      title: 'Servicios y Comunidad',
      icon: 'layers',
      items: [
        {
          label: 'Áreas comunes y horarios',
          icon: 'calendar',
          route: '/calendario-reservas',
          permissions: ['manage_reservations', 'reserve_areas'],
          isAvailable: true,
        },
        {
          label: 'Administrar reservas',
          icon: 'calendar',
          route: '/reservas-areas',
          permissions: ['manage_reservations'],
          isAvailable: true,
        },
        {
          label: 'Comunicados y Avisos',
          icon: 'bell',
          route: '/comunicados',
          isAvailable: true,
        },
        {
          label: 'Asambleas y Acuerdos',
          icon: 'landmark',
          route: '/asambleas',
          permissions: ['manage_assemblies', 'track_assembly_decisions', 'view_announcements'],
          isAvailable: true,
        },
        {
          label: 'Dashboard y Reportes',
          icon: 'bar-chart',
          route: '/dashboard-reportes',
          roles: DASHBOARD_ROLES,
          isAvailable: true,
        },
        {
          label: 'Reportes personalizables',
          icon: 'bar-chart',
          route: '/reportes-personalizables',
          roles: ['admin', 'administrador', 'superadmin'],
          isAvailable: true,
        },
      ],
    },
    {
      id: 'paquete6',
      title: 'Reportes y analítica',
      icon: 'bar-chart',
      items: [{
        label: 'Reportes y consultas',
        icon: 'file-text',
        route: '/reportes',
        roles: ['admin', 'administrador', 'superadmin', 'seguridad', 'operador'],
        isAvailable: true,
      }],
    },
    {
      id: 'paquete8',
      title: 'Seguridad Inteligente',
      icon: 'shield-check',
      items: [
        {
          label: 'Prueba de vida',
          icon: 'scan-face',
          route: '/seguridad-inteligente/prueba-vida',
          permissions: ['manage_settings', 'validate_visits', 'register_entry_exit'],
          isAvailable: true,
        },
        {
          label: 'Aforo y evacuación',
          icon: 'users',
          route: '/seguridad-inteligente/aforo-evacuacion',
          permissions: ['manage_settings', 'manage_visits', 'validate_visits', 'register_entry_exit'],
          isAvailable: true,
        },
        {
          label: 'Investigación de eventos',
          icon: 'search',
          route: '/seguridad-inteligente/investigacion',
          permissions: ['manage_settings', 'manage_visits', 'validate_visits', 'register_entry_exit'],
          isAvailable: true,
        },
      ],
    },
    {
      id: 'paquete9',
      title: 'Convivencia y Control Residencial',
      icon: 'home',
      items: [
        {
          label: 'Vehículos y estacionamientos',
          icon: 'car',
          route: '/convivencia/vehiculos-estacionamiento',
          permissions: ['manage_units', 'manage_residents', 'validate_visits', 'register_entry_exit', 'view_own_data'],
          isAvailable: true,
        },
        {
          label: 'Infracciones y descargos',
          icon: 'file-text',
          route: '/convivencia/infracciones',
          permissions: ['manage_residents', 'manage_settings', 'capture_security_evidence', 'register_entry_exit', 'validate_visits', 'view_own_data'],
          isAvailable: true,
        },
        {
          label: 'Mascotas',
          icon: 'paw',
          route: '/convivencia/mascotas',
          permissions: ['manage_residents', 'validate_visits', 'register_entry_exit', 'capture_security_evidence', 'view_own_data'],
          isAvailable: true,
        },
      ],
    },
  ];

  isExpanded(pkgId: string): boolean {
    return Boolean(this.expandedPackages()[pkgId]);
  }

  togglePackage(pkgId: string): void {
    this.expandedPackages.update((prev) => ({
      ...prev,
      [pkgId]: !prev[pkgId],
    }));
  }

  getActiveCount(pkg: PackageDropdown): number {
    return pkg.items.filter((item) => item.isAvailable && this.canAccess(item)).length;
  }

  /**
   * Paquetes que tienen al menos una opción visible para este usuario.
   *
   * Sin esto, quien no sea superusuario vería un "Plataforma" desplegable que
   * se abre vacío: la consola global es exclusiva de la plataforma, así que el
   * encabezado tampoco debe aparecerle.
   */
  visiblePackages(): PackageDropdown[] {
    return this.packages.filter((pkg) => this.getActiveCount(pkg) > 0);
  }

  canAccess(item: SubNavItem): boolean {
    if (!item.isAvailable) return false;
    const current = this.user();
    // Se comprueba antes del atajo del superusuario para que un item marcado
    // como exclusivo de la plataforma no dependa de ese `return true`.
    if (item.superuserOnly) return current?.is_superuser === true;
    if (current?.is_superuser) return true;

    const userRoleSlug = current?.role?.slug?.toLowerCase() ?? '';
    if (item.roles && item.roles.some((r) => r.toLowerCase() === userRoleSlug)) return true;

    if (!item.permission && !item.permissions?.length && !item.roles?.length) return true;
    if (item.permission && current?.role?.permissions.includes(item.permission)) return true;
    if (
      item.permissions &&
      item.permissions.some((p) => current?.role?.permissions.includes(p))
    ) {
      return true;
    }
    return false;
  }


  get initials(): string {
    const current = this.user();
    return (
      `${current?.first_name?.[0] ?? ''}${current?.last_name?.[0] ?? ''}`.toUpperCase() || 'AD'
    );
  }

  logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigateByUrl('/iniciar-sesion'),
      error: () => {
        this.auth.clearSession();
        void this.router.navigateByUrl('/iniciar-sesion');
      },
    });
  }
}
