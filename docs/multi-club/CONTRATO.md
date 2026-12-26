# Multi-club: contrato técnico

Complementa `PLAN.md` (el porqué). Esto es el cómo: nombres, firmas y reglas que no se negocian.

## 1. Identidad

- `profiles.user_id` = la persona (auth.users). `profiles.id` = esa persona **en un club**. En los perfiles de antes son iguales; **en los nuevos no**. Nunca suponer que coinciden.
- Todo lo del club (`inscripciones.player_id`, `votante_id`, `activity_log.user_id`, `push_subscriptions.player_id`, carpeta del avatar…) usa `profiles.id`.
- `user_id` solo se usa para hablar con Supabase Auth.

## 2. Club activo

- Cookie `club` = slug (httpOnly, lax, 1 año, secure en https). Decide qué club se quiere **ver**. Nunca da permiso.
- El middleware borra lo que mande el cliente y pone: `x-club-id`, `x-club-slug`, `x-club-nombre` (con `encodeURIComponent`: un encabezado no admite emojis), `x-club-status` y `x-club-explicito: 1` **solo** si salió de la cookie.
- Sin cookie: club por defecto MBA, únicamente para nombre, colores y registro.
- `/<slug>` y `/<slug>/lo/que/sea`: el middleware pone la cookie y redirige a `/` o `/lo/que/sea` conservando la query. Slugs reservados en `src/lib/slugs.ts`.

## 3. Servidor: `src/lib/miembro.ts`

```ts
export type Miembro = {
  id: string; user_id: string; club_id: string; username: string; email: string
  role: 'player' | 'admin' | 'superadmin'; aprobado: boolean; baneado: boolean
}
export async function miembroActual(
  req: NextRequest, opts?: { rol?: 'admin' | 'superadmin' }   // 'admin' acepta también superadmin
): Promise<{ ok: true; yo: Miembro } | { ok: false; res: NextResponse }>
```

- Sin sesión → 401. Club explícito → perfil de esa persona en ese club. No explícito → su único perfil aprobado; con dos o más, 403 `codigo: 'elegir'`.
- Exige aprobado (o rol admin/superadmin). Pendiente → 403 `codigo: 'pendiente'`. Sin perfil → 403 `codigo: 'sin_club'`. Error de base → 500, nunca seguir.
- **No** rechaza baneados: cada ruta conserva la regla que ya tenía.
- Lee con service role, siempre con `.eq('user_id', user.id)`.

Uso en rutas, reemplaza `auth.getUser()` + búsqueda del perfil:

```ts
const m = await miembroActual(req); if (!m.ok) return m.res
const { yo } = m   // yo.id donde antes iba user.id, yo.club_id donde iba clubId
```

Toda consulta con service role sigue llevando `.eq('club_id', yo.club_id)` o comprobando antes que el recurso es del club.

## 4. `GET/POST /api/miembro`

`GET` → 401 sin sesión, o 200:
```ts
{ estado: 'ok' | 'pendiente' | 'sin_club' | 'elegir',
  perfil: { id, username, role, avatar_url, baneado, aprobado } | null,
  club: { id, slug, nombre } | null,               // el activo
  clubes: { slug, nombre, estado: 'ok' | 'pendiente' | 'baneado' }[],   // los de esta persona
  operador: boolean }
```
Con `estado: 'ok'` y sin cookie, la pone. `POST {accion:'unirse', username?}` crea el perfil **pendiente** en el club de la cookie (`x-club-explicito`), con usuario único en ese club y correo de Auth, y avisa a sus admins.

## 5. Navegador: `src/lib/miembroCliente.ts`

```ts
export type MiembroCliente = { perfil: {...}; club: {...}; clubes: [...]; operador: boolean }
/** null = ya está redirigiendo (401 → /login; 200 con estado distinto de 'ok' → /clubes). */
export async function cargarMiembro(): Promise<MiembroCliente | null>
```
Fallo de red, 429 o 5xx **no** redirige: reintenta una vez (~1 s) y lanza un `Error` en español. La pantalla que llama lo atrapa y muestra `<ErrorReintentar />`; nunca carga infinita.

Cambiar de club es siempre navegación completa (`<a href="/slug">`, no `<Link>`): `useClub` guarda el club 5 minutos en memoria.

Toda lectura directa a Supabase desde el navegador lleva `.eq('club_id', club.id)` si abarca varios partidos o personas. No pedir `email` ni `ip_registro` de `profiles`: dejan de ser legibles (el panel los pide a `/api/admin?accion=jugadores`; Mi perfil usa el correo de la sesión).

## 6. Push

`sendPush(sub, payload)` exige `sub.club_id` y antepone `/<slug>` a `payload.url`. Todas las consultas a `push_subscriptions` que alimenten `sendPush` piden `club_id`.

## 7. Seguridad entre clubes

- Eliminar o rechazar: borra **el perfil de ese club**; la cuenta de Auth solo si no le queda ningún perfil.
- El superadmin ya no fija contraseñas: se manda un correo con enlace de recuperación. El correo es **el de Auth** (`getUserById(user_id)`), nunca `profiles.email`, que un superadmin puede editar.
- `profiles.id` jamás se pasa a `auth.admin.*`.
- Avatares en `<profiles.id>/avatar.png`: cada club tiene el suyo.
- El operador de la plataforma (`plataforma_operadores`) crea clubes; no ve sus datos.

## 8. Migraciones

1. `20261226_perfil_por_club.sql`: se corre **antes** de publicar. La app vieja sigue funcionando con ella puesta.
2. `20261227_perfil_por_club_cierre.sql`: **después** de publicar. Quita lo que solo usaba la app vieja y oculta `email` e `ip_registro`.
3. `20261228_mudanza_dominio.sql`: **después** de publicar. Suscripciones push viejas y pg_cron al dominio nuevo.
