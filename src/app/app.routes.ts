import { Routes } from '@angular/router';
import { DASHBOARD_ROLES } from './paquetes/paquete5_servicios_comunidad/cu30_dashboard_reportes/operational-dashboard.api';

import { anyPermissionGuard, authGuard, guestGuard, permissionGuard, roleOrPermissionGuard, superuserGuard } from './core/auth/auth.guard';


export const routes: Routes = [
  {
    path: 'welcome',
    loadComponent: () =>
      import('./pages/welcome/welcome.page').then((m) => m.WelcomePage),
    title: 'Taji SaaS | Planes, Precios y Seguridad Inteligente',
  },
  {
    path: 'bienvenida',
    redirectTo: 'welcome',
    pathMatch: 'full',
  },
  {
    path: 'iniciar-sesion',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./paquetes/paquete1_usuarios_condominio/cu01_autenticacion').then((m) => m.LoginPage),
    title: 'Iniciar sesión | Taji',
  },
  {
    path: 'crear-cuenta',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./paquetes/paquete1_usuarios_condominio/cu01_autenticacion').then((m) => m.RegisterPage),
    title: 'Crear cuenta | Taji',
  },
  {
    path: 'olvide-contrasena',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./paquetes/paquete1_usuarios_condominio/cu01_autenticacion').then(
        (m) => m.ForgotPasswordPage,
      ),
    title: 'Recuperar contraseña | Taji',
  },
  {
    path: 'restablecer-contrasena',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./paquetes/paquete1_usuarios_condominio/cu01_autenticacion').then((m) => m.ResetPasswordPage),
    title: 'Nueva contraseña | Taji',
  },
  {
    path: 'activar-cuenta',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./paquetes/paquete1_usuarios_condominio/cu01_autenticacion').then((m) => m.ResetPasswordPage),
    title: 'Activar cuenta | Taji',
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./shared/layout/main-layout.component').then((m) => m.MainLayoutComponent),
    children: [
      { path: 'registrar-incidencia', redirectTo: 'reportar-incidencia', pathMatch: 'full' },
      { path: 'seguimiento-incidencias', redirectTo: 'incidencias', pathMatch: 'full' },
      {
        path: 'activos',
        canActivate: [anyPermissionGuard(['manage_assets', 'manage_maintenance', 'view_general_status', 'maintain_assets'])],
        loadComponent: () => import('./paquetes/paquete4_activos_mantenimiento/cu23_gestionar_activos').then(m => m.ActivosPage),
        title: 'Inventario de activos | Taji',
      },
      {
        path: 'mantenimiento',
        canActivate: [anyPermissionGuard(['manage_maintenance', 'view_assigned_work_orders', 'update_work_order_status', 'attach_work_evidence', 'maintain_assets', 'access_assigned_external_orders'])],
        loadComponent: () => import('./paquetes/paquete4_activos_mantenimiento/cu25_mantenimiento_ordenes/mantenimiento.page').then(m => m.MantenimientoPage),
        title: 'Órdenes de trabajo | Taji',
      },
      {
        path: 'reservas-areas',
        canActivate: [anyPermissionGuard(['manage_reservations'])],
        loadComponent: () => import('./paquetes/paquete5_servicios_comunidad/cu27_reservas_areas/reservas.page').then(m => m.ReservasPage),
        title: 'Reservas de áreas comunes | Taji',
      },
      {
        path: 'identificar-activo-qr',
        canActivate: [anyPermissionGuard(['manage_maintenance', 'manage_assets', 'view_general_status', 'maintain_assets'])],
        loadComponent: () => import('./paquetes/paquete4_activos_mantenimiento/cu24_identificar_activo_qr/asset-qr.page').then(m => m.AssetQRPage),
        title: 'Identificar activo mediante QR | Taji',
      },
      {
        path: 'comunicados',
        loadComponent: () =>
          import(
            './paquetes/paquete5_servicios_comunidad/cu28_comunicados_notificaciones/announcements.page'
          ).then((m) => m.AnnouncementsPage),
        title: 'Comunicados y Notificaciones | Taji',
      },
      {
        path: 'reportes',
        canActivate: [roleOrPermissionGuard(['admin', 'administrador', 'superadmin', 'seguridad', 'operador'], [])],
        loadComponent: () =>
          import('./paquetes/paquete6_reportes_analitica/cu31_reportes/reports.page').then(m => m.ReportsPage),
        title: 'Reportes y consultas | Taji',
      },
      {
        path: 'reportar-incidencia',
        canActivate: [anyPermissionGuard(['report_incidents', 'manage_incidents'])],
        loadComponent: () => import('./paquetes/paquete3_incidencias_ia/cu18_registrar_incidencia/incident-report.page').then(m => m.IncidentReportPage),
        title: 'Reportar incidencia | Taji',
      },
      {
        path: 'analisis-incidencias',
        loadComponent: () => import('./paquetes/paquete3_incidencias_ia/cu22_analisis_ia/incident-analysis.page').then(m => m.IncidentAnalysisPage),
        title: 'Análisis de incidencias | Taji',
      },
      {
        path: 'catalogos-incidencias', canActivate: [superuserGuard],
        loadComponent: () => import('./paquetes/paquete3_incidencias_ia/cu22_analisis_ia/ai-catalog.page').then(m => m.AICatalogPage),
        title: 'Catálogos de incidencias | Taji',
      },
      {
        path: 'incidencias',
        loadComponent: () => import('./paquetes/paquete3_incidencias_ia/cu21_ciclo_atencion/incidents.page').then(m => m.IncidentsPage),
        title: 'Seguimiento de incidencias | Taji',
      },
      {
        // Cierre del alta con contraseña temporal. Va antes que el resto porque
        // `authGuard` desvía aquí a cualquier usuario que aún use la clave
        // enviada por la administración.
        path: 'cambiar-contrasena',
        loadComponent: () =>
          import('./paquetes/paquete1_usuarios_condominio/cu01_autenticacion/change-password/change-password.page').then(
            (m) => m.ChangePasswordPage,
          ),
        title: 'Cambiar contraseña | Taji',
      },
      {
        // Consola global de la plataforma. Solo lectura y solo para
        // superusuarios: `permissionGuard` no sirve aqui porque cualquier
        // administrador de condominio tiene `manage_settings`.
        path: 'plataforma/condominios',
        canActivate: [superuserGuard],
        loadComponent: () =>
          import('./core/saas/platform-tenants.page').then((m) => m.PlatformTenantsPage),
        title: 'Todos los condominios | Taji',
      },
      {
        path: 'calendario-reservas',
        canActivate: [anyPermissionGuard(['manage_reservations', 'reserve_areas'])],
        loadComponent: () => import('./paquetes/paquete5_servicios_comunidad/cu26_areas_comunes/calendario.page').then(m => m.CalendarioPage),
        title: 'Áreas Comunes y Reservas | Taji',
      },
      {
        path: 'reportes-personalizables',
        canActivate: [roleOrPermissionGuard(['admin', 'administrador', 'superadmin'], [])],
        loadComponent: () => import('./paquetes/paquete5_servicios_comunidad/reportes/reportes.page').then(m => m.ReportsPage),
        title: 'Reportes personalizables | Taji',
      },
      {
        path: 'dashboard-reportes',
        canActivate: [roleOrPermissionGuard(DASHBOARD_ROLES, [])],
        loadComponent: () =>
          import('./paquetes/paquete5_servicios_comunidad/cu30_dashboard_reportes/operational-dashboard.page')
            .then((module) => module.OperationalDashboardPage),
        title: 'Dashboard operativo | Taji',
      },
      {
        path: 'inicio',
        loadComponent: () =>
          import('./paquetes/paquete5_servicios_comunidad/cu30_dashboard_reportes/dashboard.page').then((m) => m.DashboardPage),
        title: 'Inicio | Taji',
      },
      {
        path: 'personal',
        canActivate: [permissionGuard('manage_staff')],
        loadComponent: () =>
          import('./paquetes/paquete1_usuarios_condominio/cu07_personal').then((m) => m.StaffPage),
        title: 'Personal | Taji',
      },
      {
        path: 'residentes-y-copropietarios',
        canActivate: [permissionGuard('manage_residents')],
        loadComponent: () =>
          import('./paquetes/paquete1_usuarios_condominio/cu05_residentes/resident.page').then((m) => m.ResidentPage),
        title: 'Residentes y copropietarios | Taji',
      },
      {
        path: 'roles-y-permisos',
        canActivate: [permissionGuard('manage_roles')],
        loadComponent: () =>
          import('./paquetes/paquete1_usuarios_condominio/cu02_roles_permisos').then((m) => m.Cu2Page),
        title: 'Roles y Permisos | Taji',
      },
      {
        path: 'mi-condominio',
        canActivate: [permissionGuard('manage_settings')],
        loadComponent: () =>
          import('./paquetes/paquete1_usuarios_condominio/cu03_datos_condominio/tenant-admin.page').then(
            (m) => m.TenantAdminPage,
          ),
        title: 'Mi Condominio & Suscripción SaaS | Taji',
      },
      {
        path: 'condominium/config',
        redirectTo: 'mi-condominio',
        pathMatch: 'full',
      },
      {
        path: 'sectores-unidades',
        canActivate: [permissionGuard('manage_units')],
        loadComponent: () =>
          import('./paquetes/paquete1_usuarios_condominio/cu04_sectores_unidades').then(
            (m) => m.SectoresUnidadesPage,
          ),
        title: 'Sectores y Unidades | Taji',
      },
      {
        path: 'residentes-unidades',
        canActivate: [permissionGuard('manage_residents')],
        loadComponent: () =>
          import('./paquetes/paquete1_usuarios_condominio/cu06_asociar_residentes_unidades').then(
            (m) => m.ResidentesUnidadesPage,
          ),
        title: 'Asignación de unidades | Taji',
      },
      {
        path: 'auditoria',
        canActivate: [permissionGuard('manage_roles')],
        loadComponent: () =>
          import('./paquetes/paquete2_seguridad_accesos/cu16_auditoria_bitacora').then(
            (m) => m.AuditoriaPage,
          ),
        title: 'Auditoría y Bitácora | Taji',
      },
      {
        path: 'reconocimiento-camara',
        canActivate: [permissionGuard('validate_visits')],
        loadComponent: () => import('./paquetes/paquete3_incidencias_ia/cu32_webcam/webcam.page').then(m => m.WebcamPage),
        title: 'Reconocimiento por cámara | Taji',
      },
      {
        path: 'verificacion-facial',
        loadComponent: () =>
          import('./paquetes/paquete2_seguridad_accesos/cu17_verificacion_facial').then(
            (m) => m.FacialVerificationPage,
          ),
        title: 'Verificación Facial de Residentes | Taji',
      },
      {
        path: 'visitantes',
        canActivate: [anyPermissionGuard(['manage_visits', 'register_visits', 'validate_visits'])],
        loadComponent: () =>
          import('./paquetes/paquete2_seguridad_accesos/cu08_visitantes').then(
            (m) => m.VisitantesPage,
          ),
        title: 'Visitantes y Autorizaciones | Taji',
      },
      {
        path: 'pases-qr',
        loadComponent: () =>
          import('./paquetes/paquete2_seguridad_accesos/cu09_qr_visita').then(
            (m) => m.PasesQrPage,
          ),
        title: 'Pases QR de Visita | Taji',
      },
      {
        path: 'validar-qr',
        loadComponent: () =>
          import('./paquetes/paquete2_seguridad_accesos/cu10_validar_qr').then(
            (m) => m.ControlAccesosPage,
          ),
        title: 'Validación de Accesos QR | Taji',
      },
      {
        path: 'historial-escaneos',
        canActivate: [anyPermissionGuard(['validate_visits', 'manage_visits', 'register_entry_exit'])],
        loadComponent: () =>
          import('./paquetes/paquete2_seguridad_accesos/cu10_validar_qr/qr-scan-history.page').then(
            (m) => m.QrScanHistoryPage,
          ),
        title: 'Historial de Escaneos QR | Taji',
      },
      {
        path: 'visitas-dentro',
        canActivate: [anyPermissionGuard(['manage_visits', 'register_visits', 'validate_visits', 'register_entry_exit'])],
        loadComponent: () => import('./paquetes/paquete2_seguridad_accesos/cu12_consultar_visitas_dentro/visits.page').then(m => m.VisitConsultationPage),
        title: 'Visitas y personas dentro | Taji',
      },
      {
        path: 'control-accesos',
        canActivate: [permissionGuard('register_entry_exit')],
        loadComponent: () =>
          import('./paquetes/paquete2_seguridad_accesos/cu11_control_accesos').then(
            (m) => m.ControlAccesosPage,
          ),
        title: 'Control de Accesos | Taji',
      },
      {
        path: 'turnos-seguridad',
        canActivate: [roleOrPermissionGuard(['admin', 'administrador', 'directiva', 'directorio', 'seguridad', 'guardia', 'security'], ['manage_security_shifts', 'operate_security_shifts', 'view_security_shifts'])],
        loadComponent: () =>
          import('./paquetes/paquete2_seguridad_accesos/cu13_turnos_seguridad').then(
            (m) => m.TurnosPage,
          ),
        title: 'Turnos de Seguridad | Taji',
      },
      {
        path: 'novedades-turno',
        canActivate: [roleOrPermissionGuard(['admin', 'administrador', 'directiva', 'directorio', 'seguridad', 'guardia', 'security'], ['manage_security_shifts', 'operate_security_shifts', 'view_security_shifts'])],
        loadComponent: () => import('./paquetes/paquete2_seguridad_accesos/cu14_novedades_incidentes/novedades.page').then(m => m.NovedadesPage),
        title: 'Novedades de Turno | Taji',
      },
      {
        path: 'entregas-turno',
        canActivate: [roleOrPermissionGuard(['admin', 'administrador', 'directiva', 'directorio', 'seguridad', 'guardia', 'security'], ['manage_security_shifts', 'operate_security_shifts', 'view_security_shifts'])],
        loadComponent: () => import('./paquetes/paquete2_seguridad_accesos/cu15_entrega_turno/entregas.page').then(m => m.EntregasPage),
        title: 'Entrega y Recepción de Turno | Taji',
      },
      {
        path: 'asambleas',
        loadComponent: () =>
          import('./paquetes/paquete5_servicios_comunidad/cu29_asambleas_acuerdos').then(
            (m) => m.AsambleasPage,
          ),
        title: 'Asambleas y Acuerdos | Taji',
      },
      {
        // PK08 — Seguridad Inteligente y Gestión de Riesgos · CU38
        path: 'seguridad-inteligente/prueba-vida',
        canActivate: [anyPermissionGuard(['manage_settings', 'validate_visits', 'register_entry_exit'])],
        loadComponent: () =>
          import('./paquetes/paquete8_seguridad_inteligente/cu38_prueba_vida').then((m) => m.LivenessPage),
        title: 'Prueba de vida facial | Taji',
      },
      {
        // PK08 — Seguridad Inteligente y Gestión de Riesgos · CU39
        path: 'seguridad-inteligente/aforo-evacuacion',
        canActivate: [anyPermissionGuard(['manage_settings', 'manage_visits', 'validate_visits', 'register_entry_exit'])],
        loadComponent: () =>
          import('./paquetes/paquete8_seguridad_inteligente/cu39_aforo_evacuacion').then((m) => m.OccupancyPage),
        title: 'Control de aforo y evacuación | Taji',
      },
      {
        // PK08 — Seguridad Inteligente y Gestión de Riesgos · CU40
        path: 'seguridad-inteligente/investigacion',
        canActivate: [anyPermissionGuard(['manage_settings', 'manage_visits', 'validate_visits', 'register_entry_exit'])],
        loadComponent: () =>
          import('./paquetes/paquete8_seguridad_inteligente/cu40_investigacion_eventos').then((m) => m.InvestigationPage),
        title: 'Investigación de eventos de seguridad | Taji',
      },
      {
        // PK09 — Gestión de Convivencia y Control Residencial · CU41
        path: 'convivencia/vehiculos-estacionamiento',
        canActivate: [anyPermissionGuard(['manage_units', 'manage_residents', 'validate_visits', 'register_entry_exit', 'view_own_data'])],
        loadComponent: () =>
          import('./paquetes/paquete9_convivencia_control_residencial/cu41_vehiculos_estacionamiento').then((m) => m.ParkingPage),
        title: 'Vehículos y estacionamientos | Taji',
      },
      {
        // PK09 — Gestión de Convivencia y Control Residencial · CU42
        path: 'convivencia/infracciones',
        canActivate: [anyPermissionGuard(['manage_residents', 'manage_settings', 'capture_security_evidence', 'register_entry_exit', 'validate_visits', 'view_own_data'])],
        loadComponent: () =>
          import('./paquetes/paquete9_convivencia_control_residencial/cu42_infracciones_descargos').then((m) => m.InfractionsPage),
        title: 'Infracciones y descargos | Taji',
      },
      {
        // PK09 — Gestión de Convivencia y Control Residencial · CU43
        path: 'convivencia/mascotas',
        canActivate: [anyPermissionGuard(['manage_residents', 'validate_visits', 'register_entry_exit', 'capture_security_evidence', 'view_own_data'])],
        loadComponent: () =>
          import('./paquetes/paquete9_convivencia_control_residencial/cu43_mascotas').then((m) => m.PetsPage),
        title: 'Mascotas | Taji',
      },
      {
        path: 'acceso-denegado',
        loadComponent: () =>
          import('./shared/pages/errors/system-error.page').then((m) => m.SystemErrorPage),
        data: {
          code: '403',
          title: 'Acceso denegado',
          message: 'No tienes permisos para acceder a esta sección.',
        },
        title: 'Acceso denegado | Taji',
      },
      {
        path: 'error-servidor',
        loadComponent: () =>
          import('./shared/pages/errors/system-error.page').then((m) => m.SystemErrorPage),
        data: {
          code: '500',
          title: 'Algo salió mal',
          message: 'No pudimos completar la operación. Intenta nuevamente más tarde.',
        },
        title: 'Error del servidor | Taji',
      },
      { path: '', pathMatch: 'full', redirectTo: 'inicio' },
      ...[
        { path: 'operaciones/garantias', kind: 'warranties', title: 'Garantías' },
        { path: 'operaciones/cotizaciones', kind: 'quotes', title: 'Cotizaciones' },
        { path: 'operaciones/inspecciones', kind: 'inspections', title: 'Inspecciones operativas' },
      ].map(item => ({
        path: item.path,
        canActivate: [permissionGuard('manage_settings')],
        data: { kind: item.kind },
        title: `${item.title} | Taji`,
        loadComponent: () => import('./paquetes/paquete7_operaciones/operations.page').then(m => m.OperationsPage),
      })),
    ],
  },
  {
    path: '**',
    loadComponent: () =>
      import('./shared/pages/errors/system-error.page').then((m) => m.SystemErrorPage),
    data: {
      code: '404',
      title: 'Página no encontrada',
      message: 'La dirección que ingresaste no corresponde a una página disponible.',
    },
    title: 'Página no encontrada | Taji',
  },
];
