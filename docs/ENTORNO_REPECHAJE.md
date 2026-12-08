# Configuración independiente de Web — Repechaje

Este documento resume los cambios realizados en `SI2-Web` para desvincularlo del proyecto anterior conservando el historial Git local.

## 1. Configuración de API local
- Se creó `.env` (ignorado por Git) con:
  - `TAJI_API_BASE_URL=http://localhost:8000/api/v1`
  - `TAJI_API_TIMEOUT_MS=12000`
- `npm run config` genera automáticamente [public/config/app-config.json](../public/config/app-config.json) apuntando a `http://localhost:8000/api/v1`.

## 2. Limpieza de referencias activas del proyecto original
- Se eliminó el remoto Git `origin` (`iscrisis/SI2-Web.git`) manteniendo la rama `main` y todos los commits.
- [login.page.ts](../src/app/paquetes/paquete1_usuarios_condominio/cu01_autenticacion/login/login.page.ts) y [main-layout.component.ts](../src/app/shared/layout/main-layout.component.ts): el enlace de descarga de la APK dejó de apuntar a `Gerstep360/Taji-Movil/releases` y ahora resuelve dinámicamente `/download/apk/` sobre `AppConfigService`.
- [deploy/vps.sh](../deploy/vps.sh): `/taji/downloads/` ahora hace proxy a `http://127.0.0.1:8000/downloads/taji.apk` y el repositorio Git para clonado bare se resuelve dinámicamente (`REPO` -> `origin` -> checkout local).
- [deploy/README.md](../deploy/README.md) y [README.md](../README.md): se reemplazaron los enlaces a `Gerstep360/Taji-*` por referencias locales/genéricas.
- [.github/workflows/web-checks.yml](../.github/workflows/web-checks.yml): se quitó la rama `Gerstep` y el clonado fijo de `Gerstep360/Taji-Backend.git`.

## 3. Verificación realizada
- `npm ci` con Node `24.19.0`.
- `npm run config`: configuración generada para `http://localhost:8000/api/v1`.
- `npm test -- --watch=false`: **40 archivos de prueba / 233 pruebas unitarias OK**.
- `npm run build`: compilación de producción generada en `dist/taji-web`.
