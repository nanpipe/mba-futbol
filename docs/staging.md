# Staging: probar sin tocar producción

Una copia de la app, en la rama `staging`, con **su propia base de Supabase**.
Flujo: rama de trabajo → `staging` → se prueba en el celular → `main`.
Toda migración se corre primero en staging y después en producción.

**No subir ninguna rama a GitHub hasta terminar el paso 3.** Vercel publica una
vista previa de cada rama, y si las variables de "Preview" son las de producción,
esa vista previa escribe en la base real.

## 1. Supabase (base nueva)
1. Crear un proyecto nuevo, `mba-staging`.
2. SQL Editor → pegar completo [`supabase/staging/esquema.sql`](../supabase/staging/esquema.sql) → Run.
   Si se detiene diciendo que ya hay perfiles, es la base equivocada.
3. Authentication → Email: apagar "Confirm email".
4. Authentication → URL Configuration → Site URL: `https://staging.futbolmba.com`,
   y en Redirect URLs `https://staging.futbolmba.com/**`.

## 2. Dominio
Vercel → Settings → Domains → agregar `staging.futbolmba.com` y asignarlo a la
rama `staging`. Vercel muestra el CNAME exacto; se crea en Hostinger → DNS.

## 3. Variables en Vercel
Settings → Environment Variables. A cada variable de abajo que ya exista se le
**desmarca Preview**, y se crea otra solo para Preview:

| Variable | Valor en Preview |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | las del proyecto `mba-staging` |
| `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_URL` | `https://staging.futbolmba.com` |
| `RESEND_API_KEY` | `re_staging_apagado` (falsa: no sale ningún correo; vacía rompe la app) |
| `NEXT_PUBLIC_PUSHER_APP_KEY`, `PUSHER_APP_SECRET` | par nuevo: `npx web-push generate-vapid-keys` |
| `CRON_SECRET`, `INTERNAL_API_SECRET` | dos valores nuevos al azar |

`NEXT_PUBLIC_SUPABASE_ANON_KEY` lleva la clave `anon`/`publishable`; la `service_role`/`sb_secret_` va **solo** en
`SUPABASE_SERVICE_ROLE_KEY`. Todo lo que empieza por `NEXT_PUBLIC_` queda a la vista en el navegador.

Las variables se toman al construir: después de cambiarlas hay que hacer Redeploy, y del despliegue cuya
fuente diga `staging` (no `main`).

Settings → Deployment Protection → apagar "Vercel Authentication": si no, el
celular pide cuenta de Vercel y las notificaciones internas fallan.

## 4. Primer superadmin
Después de publicar la rama y registrarse en staging, en el SQL Editor **de staging**:

```sql
UPDATE public.profiles SET role = 'superadmin', aprobado = true WHERE username = 'TU_USUARIO';
```

## Diferencias con producción
- Sin crons: el botón de Ajustes que dispara el cron lo corre a mano.
- Sin correos y sin datos reales. No copiar jugadores de producción.
