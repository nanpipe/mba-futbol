## Before starting any session (local or cloud)
More than one Claude session works on this repo. GitHub `main` is the only shared state.
1. `git pull` — never start from a stale checkout.
2. `npm install` (runs `prepare`, which enables the secret-scanning pre-commit hook).
3. Read `HANDOFF.md`: current state, pending work, who owns which area, migrations run.
4. When done: push, and update `HANDOFF.md` if state changed.

`main` auto-deploys to Vercel (production, the only environment). Never `push --force`.
Never push code that needs a migration the user hasn't confirmed running.

## Esta app se usa en un teléfono
El club entra desde el celular, y el panel de admin también. **Ante una
disyuntiva entre móvil y escritorio, gana el móvil.** Perder un icono en Chrome
de escritorio para que un formulario no se rompa en iOS es un buen cambio;
al revés no.

Antes de tocar `globals.css`, un modal o un formulario, leer
`.claude/skills/ui-movil/SKILL.md`: tiene las trampas de Safari que ya costaron
varios intentos y la receta para renderizar una pantalla y mirarla.

## Seguridad: parte de cada cambio, no un paso aparte
Antes de dar por terminado cualquier cambio en `src/app/api`, `src/lib`,
`supabase/` o las dependencias, seguir `.claude/skills/seguridad/SKILL.md`. Lo mínimo:
1. Toda consulta del servidor filtra por `club_id`, y la persona sale de `miembroActual()`, nunca del body.
2. Ruta o acción nueva = caso nuevo en `scripts/aislamiento/casos.mjs`.
3. No se sube nada sin `PASA: 0 fugas, 0 fallos` en `node scripts/aislamiento/correr.mjs`.
4. En el reporte final, decir qué se validó y qué no.

## Funciones que se apagan: el cambio llega a todas partes
Cada club prende y apaga funciones (`MODULOS` en `src/lib/modulos.ts`). Antes de
crear, cambiar o quitar una opción, decir de qué función depende. Si esa función
se apaga o se borra, la opción deja de verse **y** de aplicarse en todos lados:
1. **Una sola fuente:** `moduloActivo` en la pantalla, `moduloActivoClub` en el servidor. Función que depende de otra: `requiere` en `MODULOS`, no dos preguntas en cada sitio. Ajuste de `GAME_CONFIG`: `modulo`.
2. **Recorrer la lista:** pantallas, panel, Ajustes, rutas y acciones, cron (también lo que se repite cada semana), avisos y correos, puntaje y simulador, textos y `/ayuda`.
3. **Apagar no borra datos:** al prenderla otra vez, todo vuelve. Lo que ya estaba andando sigue de la forma más simple (una serie de minitorneos pasa a partidos normales).
4. **Quitarla del código:** `grep` de su clave y de sus ajustes en `src`, `scripts`, `supabase` y `docs` hasta que no quede nada.
5. **Prueba:** un `paso('dependencias: …')` en `scripts/aislamiento/correr.mjs` con la función apagada.

## Windows File Path Requirements (local Windows sessions only)
Applies only when running on the user's Windows machine. Cloud/Linux sessions use normal POSIX paths.
- All file paths MUST use drive letters (e.g., `C:\Users\TuNombre\...`)
- Use backslashes (`\`), NEVER forward slashes for file operations
- Use absolute paths, not relative paths without drive letters
