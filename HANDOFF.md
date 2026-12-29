# HANDOFF — estado compartido entre sesiones

Varias sesiones de Claude trabajan este repo (local en Windows y cloud). **GitHub `main` es lo único que comparten.** Esta conversación, `.env.local`, las ramas locales y la memoria de cada sesión no viajan. Si algo importa, va aquí.

**Rediseño 2027 en la rama `staging`, NO en `main`.** Las cuatro partes están hechas (2026-12-27): letra y colores, tiquete del partido en el inicio, tabla en Puntaje, Historia, votación de una pregunta por pantalla, carné en Yo, panel con menú abajo (Partido, Equipos, Jugadores, Club) y equipos en cancha con formación. **La formación necesita `20261230` ANTES del código.** Falta: probar en un iPhone de verdad y el visto bueno para `main`. Piezas: `components/{Tiquete,Segmentado,Cancha,EquiposPartido}.tsx`, clases `.titulo .subtitulo .fila .tiquete .segmentado`.

Última actualización: 2026-12-26 (local — **multi-club y mudanza a `futbolmba.com`: PUBLICADO en `main` (2026-12-26 17:32 Colombia)**. `20261227` corrida; de `20261228` solo falta borrar las suscripciones push viejas, ver §5.10. No hay partidos hasta el 2027-01-07). Antes, 2026-12-09 (cloud — MBA Wrapped en `/wrapped` con mascotas animadas, cerrado: solo admins y superadmin hasta que se prenda `wrapped_publico`; sin migraciones). Antes, 2026-11-12 (local — Fondo MBA real: libro de movimientos, aportes por partido y gastos. **Las dos cosas corridas y verificadas**: la migración y la carga de los 10 meses (saldo 627.000, 7 partidos sin registrar). Antes, 2026-11-10 (cloud): la prioridad por uniforme ya no saca a nadie con equipos confirmados; 2026-11-04: rediseño y colores por club (§5.9), corrección de equipos y recálculo por partido desde el historial, modal del recorte que quedaba tapado; **sin migraciones pendientes**).

---

## 1. Reglas de convivencia

1. **Al empezar:** `git pull`, `npm install` (activa el hook que bloquea secretos), leer este archivo.
2. **Al terminar:** push y actualizar este archivo si cambió el estado.
3. **Un dueño por área** (ver §3). Si una tarea toca un archivo de otra área, se coordina con el usuario antes.
4. **`main` despliega solo a Vercel, y es producción.** Staging: `staging.futbolmba.com`, rama `staging`, base propia (`mba-staging`); ver `docs/staging.md`. En GitHub solo viven `main` y `staging`: las ramas de trabajo se borran al integrarse, y **no se sube ninguna** hasta que las variables de Preview en Vercel apunten a `mba-staging`. Nunca `push --force`. Antes de push: `git pull --rebase`.
5. **Migraciones SQL:**
   - Las corre **el usuario**, a mano, en el SQL editor de Supabase. Ninguna sesión tiene acceso a la base.
   - **Nunca hacer push de código que dependa de una migración que el usuario no ha confirmado haber corrido.** Primero SQL, luego código.
   - Una sesión a la vez crea migraciones; los nombres llevan fecha y chocan.
   - Al crear una, agregarla a la tabla de §4 como "pendiente".
6. **Nada que mande push o email a jugadores reales** (crons forzados, notificaciones de prueba, resets de flags) sin OK explícito del usuario.
7. **Secretos:** nunca en el código, en commits ni en el chat. La sesión cloud no tiene `SUPABASE_SERVICE_ROLE_KEY` y está bien que no la tenga.

---

### Arranque automático (sesiones en la nube)
`.claude/hooks/session-start.sh` corre solo al empezar una sesión **remota** y
deja listo: dependencias, el bit ejecutable de `githooks/`, `playwright`, y un
`.env.local` **falso** para poder levantar `next dev` y tomar capturas. En la
máquina del usuario no hace nada (`CLAUDE_CODE_REMOTE`), y nunca pisa un
`.env.local` que ya exista.

Ojo: `npm install` a secas **borra** el `playwright` que instaló el hook (va con
`--no-save`). Si se pierden las capturas, reinstalarlo con
`npm install --no-save playwright`.

## 2. Trampas conocidas (cada una ya rompió algo)

| Trampa | Regla |
|---|---|
| El cliente service-role se salta RLS | Toda query en `src/app/api/**` con `createAdminClient()` lleva `.eq('club_id', clubId)`, o verifica primero que el recurso es del club. Sin club → 403 (fail closed). |
| Fechas en UTC | `partidos.fecha` es fecha de **Colombia**. Usar `fechaColombia()` / `horaColombia()` de `lib/promoHora.ts`. `new Date().toISOString().split('T')[0]` cambia de día a las 7 PM Colombia. |
| Política RLS que consulta su propia tabla | Recursión infinita, tumbó la app entera. Usar `public.mis_clubes()` / `mis_perfiles()` (SECURITY DEFINER; `mi_club_id()` desaparece con `20261227`). |
| `profiles.id` ya no es siempre `auth.uid()` | Desde multi-club, `profiles.user_id` es la persona y `profiles.id` es esa persona **en un club**. En los perfiles viejos coinciden, así que confundirlos no falla con MBA y sí con el segundo club. Servidor: `miembroActual()`; navegador: `cargarMiembro()`. Nunca pasar `profiles.id` a `auth.admin.*`. Contrato en `docs/multi-club/CONTRATO.md`. |
| Verificar RLS solo con la llave anon | "0 filas" también es lo que ves cuando rompiste todo. Probar también con sesión autenticada. |
| `activity_log.club_id` es NOT NULL | `logActivity` sin `user_id` ni `club_id` se descarta en silencio. En crons, pasar siempre `club_id`. |
| IP del cliente | Usar `getClientIp()` de `lib/rateLimit.ts`. El primer valor de `x-forwarded-for` lo controla el cliente. |
| `supabase/schema_current.sql` puede estar desactualizado | Ejemplo: decía `habilidad numeric`, pero producción tenía 1 decimal. Ante la duda, verificar en producción. |
| Invitaciones pausadas | `src/app/api/invitaciones/`, `src/lib/invitaciones.ts` y `20260805_invitaciones.sql` están en `.gitignore` a propósito. No recrearlos ni hacer commit hasta que se compre dominio. |
| `git add -A` / `git add .` | Ya metió archivos que no tocaban. Agregar archivos por nombre. |
| El service worker escondía cada deploy una vuelta | `public/sw.js` servía el HTML con stale-while-revalidate. El HTML referencia los chunks de Next por hash y los chunks se cachean para siempre, así que servir el HTML viejo arrastraba los chunks viejos: **la app entera se quedaba en la versión anterior hasta la segunda apertura**. Quien abría una sola vez después de un deploy juraba que el cambio no estaba. Corregido 2026-09-18 a network-first con caché de respaldo. Si vuelve a aparecer un "no me sale lo nuevo" en unos y en otros sí, mirar aquí antes que en permisos. |
| Código en `main` antes de su migración | Pasó con `20260917_ausencia.sql`: los commits del panel de ausencia se fueron a `main` con la migración aún pendiente. No es un error cosmético — `lib/rating.ts` pide `ausente_desde`/`ausente_hasta` en el `select` de `profiles`, y si las columnas no existen PostgREST devuelve error, `data` queda null y `applyMatchRatings` sale por `sin_jugadores`: **el rating deja de moverse en silencio**. Lo mismo tumba inscripciones, perfil, panel de jugadores y los dos crons. |
| Borrar políticas RLS por nombre | Tres veces sobrevivieron políticas del dashboard que ninguna migración conocía. Borrar por barrido (`pg_policies` + `roles && ARRAY['public','anon']`), nunca por nombre. Herramienta: `supabase/auditoria_politicas.sql`. |
| `storage.list()` corta en 100, y ese es su default | Misma familia que la de abajo, pero en el bucket: pedir la lista de una carpeta sin paginar devuelve como mucho 100 nombres, sin error. Mordió en la limpieza de fotos de partido, que borraba "todo lo que no es la vigente" sobre una lista incompleta y dejaba huérfanas vivas. Usar `listarCarpeta()` de `lib/fotosStorage.ts`. Y si una página falla, **lanzar en vez de seguir**: listar a medias y borrar "el resto" borra archivos vivos. |
| El historial solo se alcanzaba desde la tarjeta del último partido | El enlace "Ver historial →" vivía **dentro** del bloque del último partido, y ese bloque devuelve `null` si no hay partido reciente, si las votaciones siguen abiertas, si el partido no tiene foto ni reconocimientos, o si ya es día de partido pasada la hora promo. En esos días **no había ninguna forma de entrar al historial**, y como el enlace nunca se movió nadie lo notó hasta que el historial pasó a ser una pantalla con filtros. Corregido 2026-09-23: hay un enlace fijo en el pie, junto a la versión, que se pinta siempre. Regla: una pantalla a la que solo se llega desde un bloque condicional es una pantalla que a veces no existe. |
| Modal tapado por la tarjeta siguiente | Un modal declarado dentro de una tarjeta quedaba atrapado en la capa de esa tarjeta (`.fade-in` con `forwards` creaba una para siempre) y la tarjeta de al lado le quedaba encima: el recorte de la foto del partido no se podía tocar porque el contador del próximo partido se le montaba (2026-11-04). Todo modal va con `ModalOverlay`, que se pinta en `<body>` por portal. Detalle en la trampa 6 de `ui-movil`. |
| CSS y layout en móvil | Las trampas de iOS/Safari (el zoom en campos de menos de 16 px, el ancho propio de los `input` de fecha, la hidratación rota por `toLocaleString`) y la receta para renderizar una pantalla y mirarla viven en **`.claude/skills/ui-movil/SKILL.md`**, que se carga solo cuando hace falta. Leerlo antes de tocar `globals.css`, un modal o un formulario. |
| `rating_events` NO es "los partidos que jugó" | Tiene una fila por **cada miembro del club en cada partido**, juegue o no: las ausencias (`ausente`) y las faltas (`no jugó (1/3)`, `inactivo`) también dejan evento. "Jugó" es `motivos @> ["jugó"]`. Mordió en el historial (2026-10-11): filtrar por jugador traía los partidos en que estaba de viaje, y la lista contradecía a la ficha de arriba, que sí filtraba bien. Ojo: `"no jugó (1/3)"` contiene el texto "jugó" pero no se cuela, porque la contención de arreglos jsonb compara elemento por elemento. |
| PostgREST corta en 1000 filas, sin avisar | Un `.select()` sin paginar devuelve máximo ~1000 filas: no hay error, simplemente faltan datos, y cualquier conteo hecho encima queda mal. Mordió en `progreso_votaciones` (2026-09-20): mostraba "2 de 14 votaron" en partidos con 8 votantes, porque `inscripciones` (~550 filas) cabía bajo el tope pero `votos_reconocimiento` (~4.700) y `player_thumbs` (~6.200) venían cortadas. Lo peor es que **se ve bien mientras la tabla sea chica** y se rompe sola al crecer. Regla: si una query abarca varios partidos, paginar con `leerTodo()` (`src/lib/paginar.ts`), y **ordenar cada página por una columna única** (`.order('id')`) — sin `ORDER BY`, dos páginas seguidas pueden repetir filas y saltarse otras. Las queries de un solo partido o un solo jugador están bien sin paginar. |

---

## 3. Áreas y dueños

Asignar con el usuario. Hasta que se asigne, preguntar antes de tocar:

**Invariante de RLS (2026-09-17):** en el esquema `public` quedan **13 políticas, todas `SELECT` y todas `{authenticated}`**. Cero de escritura, cero concedidas a `{public}`. Eso es correcto y hay que mantenerlo: el navegador no escribe en ninguna tabla, todas las escrituras pasan por rutas de API con la service key, que se salta RLS. Una política de escritura para el cliente no habilita ninguna función del producto — abre un camino paralelo que evita todas las validaciones del API. Si una sesión cree que necesita una, primero preguntar. **Con `20261226` pasan a ser 8** (solo las tablas que el navegador lee).

| Área | Archivos principales | Dueño |
|---|---|---|
| Rating y reconocimientos | `lib/rating.ts`, `lib/reconocimientos.ts`, `api/evaluaciones`, `evaluar/` | cloud (commits 2026-09-17) |
| Equipos | `lib/equipos.ts`, `lib/alineacion.ts`, `api/equipos`, `TabEquipos` | _sin asignar_ |
| Cierre de partido / cron | `lib/partidoCierre.ts`, `api/cron/notificaciones`, `CierrePartidoCard` | local |
| Seguridad / RLS / storage | `supabase/migrations/*policies*`, rutas `api/auth/*` | _coordinar_ |

---

## 4. Migraciones

Estado según lo que el usuario confirmó en conversación. **Si no dice "corrida", preguntar.**

| Archivo | Estado | Nota |
|---|---|---|
| hasta `20260907_fix_profiles_recursion.sql` | corrida | |
| `20260907_storage_policies.sql` | corrida | crea las `mbafc_*` |
| `20260912_partido_jugado.sql` | corrida | `partidos.jugado`, `cierre_procesado` |
| `20260912_storage_sin_listado_anon.sql` | **NO CORRER** | superada por `20260917_storage_limpiar_duplicadas.sql` |
| `20260917_abstencion_reconocimientos.sql` | corrida | cloud |
| `20260917_badges_votos.sql` | corrida | 288/288 badges con conteo. Primer intento dio deadlock contra la app viva; el archivo ya va en pasos separados |
| `20260917_quitar_bug_reports.sql` | corrida | el guard la frenó con 1 fila; el usuario la revisó (era basura), la borró y volvió a correr |
| `20260917_quitar_escrituras_de_cliente.sql` | corrida | estado final verificado: 13 políticas, todas SELECT |
| `20260917_quitar_politicas_public.sql` | corrida | 14 políticas quitadas |
| `20260917_reconocimientos_revocados.sql` | corrida | cloud |
| `20260917_registro_sin_metadata_del_cliente.sql` | corrida | cloud |
| `20260917_storage_limpiar_duplicadas.sql` | corrida | quedan solo las 5 `mbafc_*`, todas `{authenticated}`. Ojo: la prueba con llave anon que se citaba aquí era del 2026-09-12, anterior a esta migración |
| `20260917_thumbs_sin_politicas.sql` | corrida | `player_thumbs` queda con RLS y cero políticas |
| `20260919_recordatorio_votar.sql` | corrida | `partidos.notif_votar_sent`, y el histórico marcado para que no salga un recordatorio retroactivo |
| `20260918_limpiar_badges_pocos_votos.sql` | corrida | borró los reconocimientos de ≤2 votos y los dejó vetados. **Pide dos cosas que el SQL no puede hacer: subir `reco_min_ganador` a 3 en Ajustes, y ♻️ Recalcular.** Ver §5.7. |
| `20260917_votos_sin_politicas.sql` | corrida o innecesaria | las 3 políticas que buscaba eran `{public}`, así que `quitar_politicas_public` las barrió igual. Estado final verificado: `votos_reconocimiento` sin políticas |
| `20260917_habilidad_precision.sql` | corrida | el usuario vio su rating corregido (3.3 → 3.05) |
| `20260917_ausencia.sql` | corrida | `profiles.ausente_desde` / `ausente_hasta`. Se deduce del recálculo total del 2026-09-17: `applyMatchRatings` pide esas columnas y devolvió ratings con dispersión real (2.78–4.00), cosa imposible si el `select` estuviera fallando. |
| `20261223_rpc_solo_servidor.sql` | corrida | cierra las funciones de la lista de espera, que se podían ejecutar con la llave pública |
| `20261112_fondo_movimientos.sql` | corrida | `fondo_movimientos`. La carga de la historia (`supabase/correcciones/20261112_fondo_historia.sql`) también se corrió. Verificado contra producción: 48 movimientos, 44 aportes por 627.000, 2 pendientes, 2 sin recoger, 2 aportes sin partido (5 y 8 de mayo) y 7 partidos jugados sin renglón |
| `20261226_perfil_por_club.sql` | corrida (2026-12-26) | resultado `0 · 8 · 0 · mba` |
| `20261227_perfil_por_club_cierre.sql` | corrida (2026-12-27) | El usuario confirmó el resultado esperado: `false · false · true · true` |
| `20261228_mudanza_dominio.sql` | **a medias** (2026-12-27) | Parte 2 corrida: pg_cron apunta a `futbolmba.com`. Falta el borrado de la parte 1, con corte `2026-12-26 17:33-05` |
| `20261229_quitar_balanceador.sql` | **staging: corrida** (2026-12-27) · **producción: pendiente** | Borra `player_knowledge`, `balancer_feedback`, `notif_digest`, `alineacion_votos`, 2 columnas de `partidos` y 5 funciones sin uso. Código primero; en producción solo cuando el rediseño esté en `main` |
| `20261230_formacion.sql` | **staging: corrida** (2026-12-27) · **producción: pendiente** | `equipos.formacion` y `equipos.alineacion`. Va ANTES del código; el código viejo no las mira. |
| `20261231_permisos.sql` | **staging: corrida** (2026-12-28) · **producción: pendiente** | El navegador deja de poder leer motivos de suspensión y correos de invitados; tope y tipo de las fotos; el usuario se limpia al registrarse; lo nuevo nace cerrado. Da igual antes o después del código. **No volver a correr `20261227` después.** |
| `20270103_goles.sql` | staging: corrido (2026-12-28) · **producción: pendiente** | Tabla `goles`, solo del servidor. Sin él la app funciona, pero guardar goles da error y no sale ninguno. |
| `20270102_camiseta_por_partido.sql` | staging: corrido (2026-12-28) · **producción: pendiente** | `partidos.camiseta_propia`. Sin él la app funciona, pero la casilla "Sin petos" da error al guardar. |
| `20270104_colores_numeros_asistencias.sql` | staging: corrido (2026-12-29) · **producción: pendiente** | ANTES del código. `partidos.colores` (uno por equipo), `puntos`, `goles_listos`, `votacion_desde`; `profiles.numero`; `goles.asistencias`. Sin él la app nueva NO funciona. `puntos_blanco/negro/morado` quedan sin uso: se borran después. |
| `20270105_temporada_2027.sql` | staging: corrido (2026-12-29) · **producción: pendiente** | Todos a 2.5, sin restar por faltar ni por no votar. UNA vez, con el código ya publicado, después del último partido de 2026 y antes del primero de 2027. Reemplaza a `20270101_arranque_en_3.sql` (borrado). |

---

## 5. Pendientes

### 5.1 Rating congelado — resuelto
Resuelto con `20260917_habilidad_precision.sql` (corrida, ver §4). Se deja el diagnóstico por si vuelve a aparecer un rating que "no se mueve".

`profiles.habilidad` en producción redondeaba a **1 decimal** al guardar. `rating_events` guarda el valor exacto (2.98, 3.08), pero el perfil quedaba en 3.0 / 3.1 (34 de 38 jugadores).

No solo escondía decimales, **congelaba el rating**: 3.00 − 0.02 = 2.98 se guardaba como 3.0, y el siguiente partido partía otra vez de 3.0. Cualquier delta menor a 0.05 se borraba.

`20260917_habilidad_precision.sql` amplía la columna a 3 decimales y reconstruye cada rating desde el ledger (3.0 + suma de deltas). No requiere cambios de código. Después de correrla, los ratings van a cambiar visiblemente.

### 5.2 Balanceador — quitado (2026-12-27, solo en `staging`)
Decisión del usuario: los equipos se arman a mano. Fuera Gemini, el reparto automático y el borrador que armaba el cron a la hora promo. En Equipos salen los confirmados "por repartir" (`accion: 'jugadores'` en `/api/equipos`, lógica en `lib/equipos.ts`). `GEMINI_API_KEY` ya no se usa. También se quitó el voto de alineación. **`20261229` va DESPUÉS del código, al revés de la regla normal.** `supabase/auditoria_tablas.sql` (solo lectura) lista las tablas y marca las que la app no conoce.

### 5.3 Anonimato de los pulgares — resuelto (2026-09-18)
`player_thumbs` conserva `thumbs club read` (SELECT, `{authenticated}`): cualquier jugador con sesión puede leer la tabla, que trae `votante_id` y `votado_id`, o sea **quién le puso pulgar abajo a quién**. La pantalla de evaluación dice "Anónimo y opcional".

Es el mismo agujero que se cerró en `votos_reconocimiento` (`20260917_votos_sin_politicas.sql`). El navegador no lee esa tabla — las dos únicas lecturas están en `api/evaluaciones` y `lib/rating`, ambas con la service key —, así que la política sobra.

Importa más desde el 2026-09-17: hasta entonces los pulgares se guardaban y no los leía nadie, así que filtrar la tabla no cambiaba el rating de nadie. Ahora que alimentan el rating, saber quién te bajó el puntaje es exactamente lo que el anonimato debía evitar.

`20260917_thumbs_sin_politicas.sql` lo cerró por barrido: `player_thumbs` queda con RLS activo y cero políticas. Comprobar con una sesión de jugador normal que `SELECT count(*) FROM public.player_thumbs` devuelve 0.

Misma situación, sin filtración de datos sensibles y por tanto sin urgencia: `equipos`, `equipo_jugadores`, `clubs`, `rating_events`, `invitados_guardados` y `badges_revocados` conservan SELECT para `{authenticated}` y el navegador tampoco los lee.

### 5.5 Medir el sesgo de los pulgares — pendiente
Quitar el premio por asistir deja la deriva casi en cero **si** los 👍 y 👎 están equilibrados (7 años hasta el techo, o sea nunca). Si el club da 70/30, la deriva sigue en 0.5 años. No sabemos la proporción real; hay que medirla, no suponerla:

```sql
SELECT value, count(*) AS n,
       round(100.0 * count(*) / sum(count(*)) OVER (), 1) AS pct
FROM public.player_thumbs GROUP BY value;
```

Con 👍 por encima de ~60% conviene subir `reco_thumbs_paso` (Ajustes → Puntaje → Pulgares) y volver a recalcular.

### 5.6 Revisión de seguridad 2026-09-18
Se revisaron los 24 commits de la sesión cloud (`8941b9b..HEAD`): rutas de API nuevas y tocadas, y las 12 migraciones. **Sin hallazgos de severidad alta o media.** Lo que se verificó y quedó limpio:

- `/api/auth/stamp-registro` — el `club_id` sale de `getClubId(req)`, y el middleware **borra** `x-club-id` de la petición antes de poner el suyo (`middleware.ts:138`), así que no se puede falsear por cabecera. La ruta entra en el matcher.
- `perfil_jugador`, `quitar_badge`, `restaurar_badge`, `recalcular_ratings`, `marcar_ausencia` — todas exigen admin, filtran por `club_id`, y validan ids con `isUUID` / fechas con `isDate` (regex + parseo).
- `recalcular_ratings` es superadmin-only y sus tres escrituras (`rating_events` delete, `profiles` update, `partidos` select) van filtradas por club.
- `sendBadgeRemovidoEmail` escapa `motivo`, `username` y los nombres de badge con `esc()`.
- La abstención en `POST /api/evaluaciones` está acotada por `validCategorias` + `seen` + el UNIQUE de la tabla: como mucho una fila por categoría.
- Las 12 migraciones solo **quitan** permisos. Ninguna abre nada.

**Punto latente, no explotable hoy, para cuando se retome multi-club:** `stamp-registro` usa `ip_registro IS NULL` como candado de un solo uso. Si `getClientIp` devuelve `unknown`, `ip_registro` se queda en NULL y el endpoint sigue llamable — y reescribe `club_id`. Con un solo club y las cabeceras saneadas no lleva a ninguna parte. Cuando existan subdominios por club, cambiar el candado a "solo si el perfil se creó hace menos de X minutos", o sellar `club_id` una sola vez aparte de la IP.

### 5.7 Configuración de puntaje — al día (2026-09-19)
Todo lo que quedaba del panel está aplicado:

- `reco_min_ganador` = **3**. El quórum asigna con `votos ≥ 5` **O** `votantes ≥ 8`; ese "o" dejaba pasar a un ganador de 2 votos en un partido concurrido, y el piso de 2 no lo frenaba.
- `reco_castigo_no_votar_desde` **configurada**. Sin fecha no se castiga a nadie; con fecha, solo cuentan los partidos de ahí en adelante. Lo anterior queda como lo que fue, un período en que nadie sabía que la regla existía.
- ♻️ Recalcular corrido después de la limpieza de reconocimientos de ≤2 votos.

**Si alguna vez hay que volver a recalcular**, revisar antes estos tres valores: el recálculo aplica las reglas de HOY a todo el historial, y la fecha del castigo es lo único que evita que la regla de no votar se vuelva retroactiva.

### 5.8 Límites del plan gratis — medido 2026-09-21, sin acción urgente

Herramienta: `supabase/auditoria_peso.sql` (no es migración, no cambia nada).

Medido en producción: **storage 56 MB de 1 GB (5,5%), creciendo 119 MB/año → ~8 años de margen.** La base de datos crece ~12 MB/año contra 500 MB, o sea décadas.

- **NO hay que borrar historia cada año.** Es la conclusión importante y es contraintuitiva. Las tablas que más crecen (`player_thumbs`, `votos_reconocimiento`) son filas de puros uuid: a tres años juntas no llegan a 10 MB. Borrar historia no libera nada que importe **y rompe el recálculo de rating**, que replaya todos los partidos desde el principio para reconstruir el ledger. Si una sesión futura propone un purgado de datos "por espacio", esto es la respuesta: no.
- **Lo que sí crece son las fotos de partido**, y se suben **sin comprimir** (hasta 8 MB, `api/admin/foto/route.ts`). Los avatares sí se comprimen (800px, máx 1 MB, `perfil/page.tsx`) y se sobrescriben, así que están acotados.
- **Fuga conocida, no cuantificada:** el nombre del archivo lleva timestamp (`<partido_id>/foto-<ms>.jpg`), así que volver a subir la foto de un partido crea otra y **nada borra la anterior** — ni borrar el partido. Consulta 6 del script.
- **Lo que el SQL NO puede ver: el egress, 5 GB/mes.** Está solo en el dashboard (Settings → Usage). Es el límite que no avisa con años de anticipación. La foto del último partido la descarga cada jugador cada vez que abre el home.
- **Idea descartada (por ahora): app aparte para consultar historial.** Los números no la justifican, y un segundo proyecto gratis de Supabase **se pausa a los 7 días sin actividad** — un historial que se consulta de vez en cuando estaría caído casi siempre. Si algún día hace falta un archivo permanente, lo que no se cae es no tener base: un HTML/JSON estático generado una vez al año en GitHub Pages.
- **Cuidado con la tasa:** los 8 años salen de una ventana de ~3 meses de fotos, y las cámaras de celular crecen con los años. Contar con 5 o 6, no con 8.
- Pendiente menor: `activity_log` tiene 87 sitios que escriben y **nada que borre**. ~2 MB/año, no urge, pero es la única tabla que crece por uso y no por partidos.

### 5.4 Otros
- **Invitaciones por correo:** pausadas. Multi-club ya no usa subdominios (§5.10).
- **Prueba de aislamiento entre clubes:** hecha, `node scripts/aislamiento/correr.mjs` (local, contra un imitador de Supabase; nunca toca producción). Falla si aparece una ruta o acción sin caso. **Correrla al tocar `src/app/api`.** `--servir` levanta la app con datos de mentira para mirar pantallas.
- **Verificar en Vercel** que `NEXT_PUBLIC_SITE_URL` no sea localhost.
- **Recordatorio de votación:** desde 2026-09-28 sale a las **10 PM del mismo día del partido** (ver §6), y solo si la votación no llegó a `reco_min_votantes`. Vale la pena mirar el `activity_log` esa noche: `recordatorio_votar` (con cuántos push/email salieron) o `recordatorio_votar_omitido` si ya había quórum.
- **Prueba funcional con sesión de jugador, sin hacer:** las migraciones de RLS quitaron todas las políticas de escritura. La app no debería notarlo (el navegador no escribe en ninguna tabla: cero `insert`/`update`/`delete`/`upsert` y cero `.rpc()` en los doce archivos que usan el cliente de navegador), pero eso se verificó leyendo el código, no usando la app. Falta abrir home, lista del partido, historial y perfil con una sesión de jugador normal, e inscribirse y retirarse.
- **`avatars`: sin verificar si alguien subió algo** mientras existieron las políticas concedidas a `{public}`. La consulta que lo responde: `SELECT name, owner, created_at FROM storage.objects WHERE bucket_id='avatars' AND (owner IS NULL OR (storage.foldername(name))[1] <> owner::text)`. 0 filas = nunca se abusó.
- ~~`tsconfig.tsbuildinfo` versionado~~ — resuelto: destrackeado y `*.tsbuildinfo` en `.gitignore`.

---

### 5.9 Diseño — en curso (desde 2026-11-02)
Auditoría completa en `docs/diseno/INFORME.md` (+ `mockup.html` con editor de colores, + arnés de capturas en `docs/diseno/arnes/`). Orden acordado con el usuario:
1. ✅ Arreglos rápidos (2026-11-02): 11 campos < 16 px, contraste de `--text-dim`/bordes, barra del inicio a 44 px, votación a 44 px, botón principal deshabilitado en gris.
2. ✅ Tokens sin cambio visual (2026-11-02): `--primary*` (marca) vs `--pos*` (subió/ok), y semánticos fijos `--neg-*`, `--warn-*`, `--info-*`, `--mini*`, `--portero`. Verificado con 13 capturas idénticas byte a byte. **Código nuevo: marca → `--primary`, "subió/ok/confirmado" → `--pos`, nunca `--green` (queda solo como alias).**
3. ✅ Colores por club (2026-11-02): `lib/tema.ts` (puro: `parseTema`, `derivarTokens`, `chequeosTema`), `lib/temaServidor.ts` (lectura con caché de 60 s), `<style id="tema-club">` en `layout.tsx`, `theme-color` y manifest. Se guarda en `app_settings` clave `tema` con `guardar_tema` (solo superadmin). **Sin migración.** Editor en Ajustes → Club → "Colores del club". Con los colores de MBA no se inyecta nada (manda `globals.css`). `parseTema` es la barrera contra XSS: solo `#rrggbb` y un fondo de la lista.
4. ✅ Rediseño "Cancha nocturna", primera tanda (2026-11-02): letra del sistema para todo (sale DM Serif; `.mono` ahora es letra del sistema con cifras tabulares, `.num` es DM Mono de verdad), nada bajo 12 px, radios `--r-sm/md/lg`, `.btn` con `min-height: var(--tap)` (44 px), sin el "MBA FC" de 64 px en el inicio (el nombre va en la barra con la última palabra en `--primary`), fecha y hora en una línea, marcador en `--text`, navegación del admin en cuadrícula 4×2 con icono y nombre, segmentados y contadores de /puntaje y /historial a 44 px.
   ⏳ Lo que queda del informe: votación de a una categoría (§2.3), rejilla de inscritos del panel (§2.9), barra inferior de secciones (P2 #19), áreas seguras de iOS (verificar en iPhone primero), correos con el tema (fase 4 opcional), fuentes con `next/font`.
5. ✅ Inicio (2026-11-03): tocar la tarjeta de CUPOS baja a la lista; confirmados y espera en dos columnas; el formulario de invitado queda detrás de "+ Invitado".
6. ✅ Modal del recorte tapado por el contador (2026-11-04): ver §2 y la trampa 6 de `ui-movil`.
Pendiente suelto: `var(--surface)` no existe y se usa en `TabPartidos` (esas cajas quedan sin fondo).

7. ✅ Panel parejo (2026-12-28, solo en `staging`, sin migración). **Reglas para código nuevo:** todo icono sale de `components/Icono.tsx` y toma el color del texto (emoji solo para insignias, rangos y pulgares de la votación); opciones y filtros con `Chip`; el resultado de una acción con `Aviso` (fijo abajo, el error no se va solo; no usar `alert` ni cajas arriba); lo abierto se resalta con `summary.fila` o `aria-expanded`; `--amber` = falta algo, `--red` = error o borrar, `--pos` = salió bien. Lo que hace cada perfil está en `docs/perfiles/`.
   Reglas de servidor nuevas: los cupos se cuentan solo con `contarConfirmados`, la espera sube solo con `liberarCupos` (`lib/cupos.ts`, avisa a quien sube) y todo aviso pasa por `canalesClub`. Los resultados de la votación no se ven hasta que cierra. Un aviso manual pide confirmar a quién le llega.

### 5.10 Multi-club y mudanza — publicado 2026-12-26 17:32 (Colombia)
Plan en `docs/multi-club/PLAN.md`, reglas técnicas en `docs/multi-club/CONTRATO.md`. Orden:
1. ✅ `20261226` corrida.
2. ✅ Vercel: `NEXT_PUBLIC_SITE_URL` y `NEXT_PUBLIC_APP_URL` = `https://futbolmba.com`, y publicar. Site URL de Supabase Auth al mismo valor.
3. ✅ `20261227`, pg_cron al dominio nuevo y operador en `plataforma_operadores` (2026-12-27). Falta borrar las suscripciones push viejas (`20261228`, parte 1).
4. Comprobar entrar, inscribirse y que `mba-futbol.vercel.app` muestre "Nos mudamos a futbolmba.com" con los pasos (2026-12-27: el usuario pidió volver a decir la dirección nueva). Correo de aviso enviado a 32 personas el 2026-12-27; el botón que lo mandaba ya se quitó. **La dirección vieja queda apagada a propósito**, también para el cron: todo `/api/*` da 410.

Sin comprobar: Safari/iOS, push y correos reales, Supabase real. Cerrado el 2026-12-27: `/api/auth/resolver` ya no devuelve correos (entrar con usuario lo hace el servidor; con correo, el navegador directo). Recuperar la clave sale siempre por Resend con `token_hash`: el enlace PKCE de Supabase no abría fuera del navegador que lo pidió (app instalada → Safari). También, `disparar_cron` manda `?club=` para mover solo su club. Conocido: dos recálculos a la vez del mismo partido podrían restar dos veces (`revertMatchRatings`).

Idea sin aprobar: `docs/v2-canchas.md`.

### 5.11 Depuración, tutorial y seguridad — 2026-12-28, solo en `staging`
- **Caprichos nuestros = interruptor** (`regla: true` en `lib/modulos.ts`): exigir uniforme propio, que faltar baje el puntaje. El aviso que insistía con la foto se quitó del todo. MBA los conserva; un club nuevo nace sin ellos y sin pulgares.
- **Fuera del panel:** cron a mano, correos y avisos de prueba, recomprimir fotos, la pestaña Revisar, y las rutas `cron/cupos` y `admin/avatar`. Para probar el cron: llamar `/api/cron/notificaciones?club=<id>` con su secreto.
- **"Deshacer"** al quitar a alguien de un partido o un reconocimiento (`onDeshacer` en `Aviso`; el servidor dice si se puede). Equipos avisa si te vas sin guardar.
- **Tutorial en `/ayuda`**, por perfil. Si cambia una regla, cambiar ahí y en `docs/perfiles`.
- **Seguridad en cada cambio:** `.claude/skills/seguridad/SKILL.md`, enlazada en `CLAUDE.md`.
- `npm audit` queda con 5 avisos altos que vienen de `resend` 4 (convertir HTML a texto). Ese código solo corre con correos hechos en React y aquí no hay; se quitan subiendo a `resend` 6, con prueba de correo real.
- `CRON_SECRET` de producción cambiado el 2026-12-28 en Vercel y pg_cron; el cron responde 200 (confirmado por el usuario).
- **Calendario** (`lib/calendario.ts`): iPhone usa `/api/calendario` (.ics, sin sesión y sin leer la base a propósito); el resto, Google Calendar.
- **Camiseta** (`lib/camiseta.ts`): si el club exige uniforme, o el partido va "sin petos", el inicio dice qué color llevar; sin equipos confirmados, los dos. La repetición semanal no copia la casilla.
- **Pulgares:** no mueven el puntaje si votaron menos de `reco_min_votantes` (decisión del usuario, 2026-12-28). Recalcular lo aplica también hacia atrás.
- **Goles y asistencias** (`usar_goles`, `lib/goles.ts`, `components/admin/GolesPartido.tsx`): el admin los anota con el marcador; sin minitorneos ni invitados. Reparten Goleador y Asistidor (empate: para todos los del tope) y esos sí suman puntaje. La tabla de goleadores es del año en curso.
- **Remitente de correos:** `noreply@futbolmba.com`, fijo en `lib/email.ts`. `RESEND_FROM_EMAIL` ya no se lee y se puede borrar de Vercel. Producción sigue con el remitente viejo hasta que este código llegue a `main`: no borrar antes el dominio viejo de Resend. Supabase Auth (SMTP) tiene su propio remitente, en su panel.
- **Votación automática** (`abrirSiListo` en `lib/partidoCierre.ts`): abre cuando están marcador, goles y foto, hasta 3 días después del partido. El plazo cuenta desde `votacion_desde`: cierra esa medianoche, o la siguiente si abrió después de las 10 PM.
- **Colores y equipos**: `partidos.colores` lleva un color por equipo en orden A, B, C…; su largo dice cuántos equipos hay (2, o 3 a 6 en minitorneo). `partidos.puntos` va en el mismo orden. Con equipos armados ya no se cambia cuántos son.
- **Repartir equipos** (`TabEquipos`): camiseta, arrastre (`hooks/useArrastre.ts`, dedo y mouse, sin librería) o "Repartir al azar" (`repartir` en `lib/formacion.ts`): parejo en cantidad y porteros separados, NO en puntaje.
- **Número de camiseta** (`profiles.numero`): antes se adivinaba del final del usuario; ahora se guarda, y lo del usuario queda de respaldo.
- **Temporada** (`temporada_desde` en `app_settings`, `lib/temporada.ts`): lo anterior a esa fecha queda congelado; corregirlo o recalcular no mueve el puntaje de hoy.
- **Datos de ejemplo en staging:** `supabase/staging/datos_demo.sql` y `datos_demo_borrar.sql`.
- Decidido que NO: equipos parejos automáticos. El usuario ve la app completa; el resto de `docs/investigacion-apps.md` queda sin aprobar.

## 6. Decisiones de producto vigentes

- **Rating v2** (`lib/rating.ts`):
  - Base 2.5 desde 2027 (antes 3.0), rango 1–5. Pasos de 0.02: ganó + / perdió −, reconocimientos ±, pulgares por escalones. Quien queda en espera está exento.
  - **Jugar vale 0, a propósito** (2026-09-17). Antes inscribirse daba +0.02 y era el único término sin contrapeso: ganar/perder es suma cero entre equipos, pero el premio por aparecer se lo llevaba todo el que jugaba, siempre. A dos partidos por semana eso son +2.0 al año — los habituales llegaban al techo de 5.0 en menos de un año y el rating dejaba de distinguir a nadie, el mismo problema que con todos clavados en 3.0 pero apilados arriba. El incentivo de ir no desapareció, cambió de lado: faltar tres seguidas resta. **No volver a agregar un premio por asistir sin resolver antes la deriva.**
  - Deriva que queda: los pulgares NO son de suma cero. Si el club da muchos más 👍 que 👎, todos suben. Se amortigua subiendo `reco_thumbs_paso`. Medir antes de tocar, con la consulta de §5.5. El sesgo de reconocimientos (5 positivos vs 3 negativos de fábrica) aporta +0.003 por partido.
  - **Castigo por no votar** (Ajustes → Puntaje): jugaste y no entregaste evaluación → −0.02. Cuenta como votar cualquier envío: votos, abstenciones ("No aplica") y pulgares — se castiga no abrir la pantalla, no el contenido. Tiene **tres condiciones, y las tres importan**:
    1. `partidos.evaluaciones_ya_abiertas` es true. Sin esto, un partido al que solo se le cargó el marcador castigaría a los 14 por algo que nunca pudieron hacer.
    2. La fecha del partido es `>= reco_castigo_no_votar_desde`. **Esa fecha no tiene default: vacía = no se castiga a nadie.** Es lo que impide que un recálculo vuelva la regla retroactiva sobre los partidos de cuando nadie sabía que existía.
    3. La votación NO llegó a `reco_min_votantes`. Si alcanzó el quórum, los reconocimientos se repartieron igual y nadie salió perjudicado — el castigo existe para que haya votos suficientes, no para cobrarle a cada quien.
  - `reco_castigo_no_votar` (bool) es el interruptor general por encima de todo eso.
  - **Faltas con racha** (`lib/faltas.ts`, `rating_faltas_gap`, default 3): no inscribirse solo resta desde la tercera falta **seguida**. Restar en cada partido castigaba a quien no puede un día fijo — el club juega martes y viernes, y el que solo puede martes perdía 0.02 cada viernes para siempre. Cortan la racha: jugar, quedar en espera, una ausencia marcada por admin, y los partidos anteriores a su llegada al club. Las faltas que no llegan al gap dejan un `rating_event` con delta 0 y motivo `no jugó (1/3)`, para que quede el rastro.
  - Tope por partido: ±0.075 normal, ±0.15 minitorneo. Se muestra con 2 decimales (`formatRating`).
  - Se aplica una vez por partido, al cerrar evaluaciones y con resultado, vía `rating_events`.
  - **Recálculo total** (Ajustes → Puntaje → "Recalcular ratings", superadmin): borra `rating_events`, vuelve todos a 3.0 y replaya cada partido en orden cronológico con `applyMatchRatings`. Replay y no SQL a propósito: el cálculo depende de badges, pulgares, resultado, equipos, inscripciones, ausencias y tres settings, así que una versión en SQL sería una segunda implementación y se separaría en el primer cambio de reglas. Va por lotes de 12 partidos (el historial completo son cientos de consultas y la función se cortaría por tiempo); el cliente recorre los lotes con el cursor `siguiente_fecha`. Es seguro repetirlo: el ledger es función pura de los datos. **Un jugador baneado o sin aprobar queda en 3.0** — el motor solo califica a quien está activo hoy y no hay registro histórico de esos campos.
- **La fórmula del puntaje vive en `lib/puntaje.ts`, no en `lib/rating.ts`** (2026-09-25). `calcularPuntaje()` es pura (no toca la base) y la usan los dos lados: el servidor para escribir `rating_events`, y el simulador de `/puntaje` en el navegador. **No reimplementar la cuenta en la UI.** Un simulador con su propia copia de la fórmula se desincroniza al primer cambio de reglas y queda mintiendo con cara de autoridad — y la gente hace cuentas con él. El refactor se verificó comparando 6.635.520 combinaciones contra la implementación vieja: 0 diferencias.
  - Los textos de `motivos` (`ganó`, `reconocimiento+ ×2`, `no jugó (1/3)`) **se guardan en la base y se filtran con `motivos @> ["ganó"]`** desde el historial. Cambiarles el texto rompe los filtros y la ficha. Para mostrarlos hay `explicarMotivo()`, que traduce sin tocar lo guardado.
  - `formatDelta()` usa 2 decimales salvo cuando el tercero no es cero, que pasa **solo** cuando el tope recortó el partido: `(0.075).toFixed(2)` da `"0.07"`, y la tarjeta mostraba `+0.07` dos renglones arriba de un texto que decía "el tope es ±0.075".
- **Pantalla `/puntaje`: reglas + simulador** (2026-09-25). Nació de un reclamo directo: nadie sabía por qué su número se movía. Las reglas estaban escritas, sí — en un comentario de `lib/rating.ts`, que no es donde alguien del club vaya a leerlas. Los umbrales los sirve `/api/puntaje` desde `app_settings`, **no van escritos a mano en la pantalla**: el día que el admin suba "pulgares por escalón" de 3 a 4, una pantalla con la regla quemada seguiría enseñando la vieja. Se entra desde la frase "⭐ Tu puntaje se gana en la cancha" del home y desde cada tarjeta de partido.
- **Movimiento de puntaje por partido** (2026-09-25, `MatchResultCard`): quién subió y quién bajó, con el renglón exacto ("ganó · 🏆 MVP · 4 👍") al lado de la cifra. Va **plegado**, con el delta propio visible en la cabecera: son 14 jugadores por partido y el historial pinta 15 partidos seguidos. Salen los que jugaron aunque queden en 0.00 (empatar y no ganar nada *es* el resultado; esconderlo parece que faltaran datos) y, de los que no jugaron, solo los que perdieron algo por inactividad — el resto sería el club entero con un 0.00 al lado. La sección no existe hasta que cierran las votaciones, porque hasta entonces no hay `rating_events`.
- **Partidos que se repiten cada semana** (`lib/recurrencia.ts`, 2026-09-27). Al crear un partido, "🔁 Repetir cada semana" guarda una **plantilla** y el cron va creando de a uno, manteniendo `SEMANAS_ADELANTE` (2) por delante. El primer intento fue crear N de golpe: funcionaba, pero dejaba el calendario con ocho tarjetas de partidos a mes y medio vista y eso no se puede mirar.
  - **Sin migración**: la plantilla vive en `app_settings` bajo `partidos_recurrentes`. Una tabla nueva obligaría a que el usuario corriera SQL antes de poder desplegar.
  - **`creado_hasta` es lo que lo hace seguro**: la plantilla solo genera fechas posteriores a la última que generó. Por eso el cron puede correr cada minuto sin duplicar, y **un partido que el admin borre no vuelve a aparecer solo** — que es lo que uno espera al borrarlo. Si el `upsert` de settings falla después de insertar, tampoco se duplica: la pasada siguiente ve esas fechas ocupadas.
  - Las fechas se suman en UTC sobre la fecha pelada (`partidos.fecha` es DATE sin zona, Colombia no tiene horario de verano). Verificado con 15 casos: idempotencia, borrado que no revive, serie dormida que se pone al día sin crear fechas viejas, y cruce de fin de año.
  - El 🔁 de la tarjeta se decide **por día de la semana**, no por qué fila creó cuál: el vínculo partido→plantilla necesitaría una columna. Lo que dice la tarjeta es "los martes se crean solos", que es un hecho del calendario, no de esa fila.
  - "Dejar de repetir" borra la plantilla y **no toca los partidos ya creados**: puede haber gente inscrita.
- **Las notificaciones de partido SÍ tienen hora por defecto** (`lib/notifHorario.ts`, 2026-09-27). `notif_apertura_at` y `notif_recordatorio_at` son un **override**, no la única fuente: sin ellos la apertura sale 5 min antes de que abran inscripciones y el recordatorio 9 h antes del partido. El panel decía "📣 Sin notif. apertura" en todos los partidos sin override — o sea en casi todos — y eso es falso: el aviso iba a salir igual. Ahora la tarjeta muestra la hora calculada y si es `(automático)` o `(a mano)`. El cálculo lo comparten el cron y el panel, por el mismo motivo que `lib/puntaje.ts`.
  - **Las fechas de esa pantalla se arman a mano, no con `toLocaleString`.** Node y Chrome escriben el "a. m." con espacios distintos (uno normal, otro angosto), y como esto se pinta en servidor y en cliente React lo cuenta como hydration mismatch y regenera el árbol. Salió al renderizar la pantalla en Chromium. Usar `fechaHoraCO()` / `fechaHoraCortaCO()`.
- **Panel de partidos: los inscritos van DENTRO de la tarjeta** (2026-09-27). Antes el bloque de inscritos vivía al final de la pantalla, debajo de toda la lista: con seis partidos ya tocaba scrollear media pantalla para ver a quién se acababa de marcar, y crece con cada partido que se agregue. Ahora la tarjeta abre y cierra (igual que en Jugadores) y adentro van las acciones (editar / avisos / eliminar), el horario de notificaciones y los inscritos. Se quitó la columna de tres botones al lado de cada fila y el grid de dos columnas (`.admin-partidos-grid`, borrado de `globals.css`).
- **Cambios automáticos en la alineación** (`lib/alineacion.ts`, 2026-10-11). Los equipos se guardan por jugador (`equipo_jugadores`), no por inscripción. Hasta acá, cuando alguien salía con los equipos ya armados, el sistema subía al primero de la espera pero **no tocaba la alineación**: el que se fue seguía apareciendo en su equipo y el que entró no aparecía en ninguno.
  - Ahora `sincronizarAlineacion()` compara la alineación con los confirmados de **ahora** y corrige: el que entra ocupa el lugar exacto del que sale (mismo equipo, mismo puesto en la banca y en el arco). **No reequilibra** — si sale uno bueno y entra uno flojo, eso lo arregla un admin a mano. Decisión del usuario.
  - No guarda estado, así que da igual por qué camino salió alguien. La llaman los cuatro: el jugador se baja (`DELETE /api/inscripciones`), y en `api/admin` `remover_partido`, `mover_espera` y `promover_espera_manual`. Correrla dos veces no cambia nada la segunda.
  - **Se avisa por push a los del partido solo si los equipos ya estaban confirmados.** Con un borrador se corrige en silencio: nadie lo vio todavía.
  - Si se va el **portero fijo**, el equipo pasa a rotar el arco y el que entra se suma al final de la banca. A los admins se les escribe aparte **solo** en ese caso o cuando un equipo queda corto: el aviso de cada baja ya les llega por `notifyAdmins('baja')`.
  - Desde el rediseño, `equipos.alineacion` (ids de jugadores e invitados: arquero, líneas, banca) y `equipos.formacion` (`'2-3-1'`, sin arquero) mandan. `portero_fijo_id`, `rotacion_banca` y `rotacion_portero` (nombres de usuario) solo los usa `main`; se borran cuando `main` tenga el código nuevo. Prueba: `npm run check:formacion`.
  - Pendiente, ya conversado: **capitanes**. Se eligen al armar equipos, como el portero, **solo si no juega ningún admin**. Preferidos: juli9, jbravo30, marin5, magic80; si no hay ninguno en el equipo, el de mayor puntaje. Necesita migración (`equipos.capitan_id`).
- **Fondo MBA: el libro de la plata** (pestaña 💰 del admin, `lib/fondo.ts`, `lib/fondoConfig.ts`, tabla `fondo_movimientos`, rehecho 2026-11-12). El número grande es el **saldo**: `recaudado + gastado + ajustes`, con `gastado` guardado en negativo para que el desglose cuadre con su total sin restar a mano.
  - **Lo que había antes era otra cosa, y por eso se reemplazó.** Era una cuenta teórica (1.000 parejo por persona y por partido, derivada de las inscripciones) sin forma de escribir nada: lo recaudado bruto desde el primer partido, que no bajaba nunca. La plata de verdad se lleva a mano en un mensaje de WhatsApp, y los gastos salían de la cuenta sin aparecer en ninguna parte. `APORTE_POR_PERSONA` se fue: 14.000 es un precio, y una constante recalculaba toda la historia con el valor nuevo. Ahora es el ajuste `fondo_aporte_partido`, que **solo** prellena el formulario.
  - **Cinco tipos, con el signo dentro del monto** y un CHECK que los ata: `aporte` (>0), `gasto` (<0), `ajuste` (≠0, para cuadrar contra el saldo real de la cuenta Nu), `sin_recoger` (0) y `pendiente` (0). Los dos últimos valen cero a propósito: dejan constancia de que el partido ya se revisó sin inventarle un monto, y no ensucian el `SUM`.
  - **Un solo renglón por partido**, por un índice único **parcial**. Por eso `fondo_partido` busca y decide en vez de usar `upsert`: PostgREST no puede nombrar un índice parcial como árbitro de `ON CONFLICT`. El índice igual hace falta — es lo que frena a dos admins registrando el mismo partido a la vez.
  - **Lo que no está registrado se muestra, no se esconde.** La vista "por partido" pinta en ámbar cada partido jugado sin renglón de fondo. Con la historia cargada quedaron **7**, confirmados contra producción: 16 jun, 3 y 13 jul, y 4, 7, 11 y 14 de agosto. La lista de WhatsApp no podía señalarlos, y es la mitad de para qué existe la pantalla. **Ojo con el 13 de julio: es lunes**, y el club juega martes y viernes — puede ser un partido suelto o una fecha mal puesta al crearlo.
  - **El ranking reparte el monto REAL** de cada partido entre los que estuvieron (confirmados + invitados), no 1.000 parejo. Un partido sin plata recogida no le suma a nadie. El redondeo se deja para `formatoPesos`: la suma de las cuotas redondeadas puede no dar el total al peso, y da igual porque el número grande sale de `calcularSaldo`, no del ranking. Los aportes sin inscritos registrados (los dos de mayo, anteriores al primer partido que hay en la base) salen en su propia línea en vez de diluirse entre todos.
  - **Sigue contando desde `inscripciones` confirmadas**, no desde `rating_events`: un partido que nadie cerró no tiene eventos de puntaje, pero la cancha se pagó igual.
  - **`GET ?accion=fondo` devuelve 500 si la consulta falla**, en vez de un payload vacío como el resto de los GET del panel. Un fondo en $ 0 con cara de dato correcto es peor que una pantalla que dice que algo se rompió.
  - La tabla queda con **RLS y cero políticas**: una de lectura para `{authenticated}` publicaría la plata del club a cualquier jugador con sesión. Decisión del usuario: el fondo lo ven solo admins y superadmin, y **registrar gastos también lo pueden hacer los admins**, no solo el superadmin.
  - Carga de la historia: `supabase/correcciones/20261112_fondo_historia.sql`, idempotente, con dos fechas corregidas (la lista decía 20 may y 19 ago; los partidos fueron el 19 y el 18) y un guard final que **aborta si lo recaudado no da 627.000**.
- **Hora promo del club** (default 2 PM): se promueven invitados y el home deja de mostrar el partido anterior.
- **Cierre de partido:**
  - El partido se ve hasta hora + 1 h. Desde el inicio se ocultan inscribirse / cancelar / invitados.
  - A hora + 1 h: con **más de 12 confirmados** (invitados incluidos) se marca jugado y abren votaciones solas. Si no, se pregunta a los admins por push.
  - La tarjeta "¿Se jugó el partido?" (home y panel admin) pide marcador y foto. "Sí" abre votaciones de inmediato; "No" no abre nada y revierte el rating.
- **Ausencia** (`lib/ausencia.ts`, dentro de **Editar** en Admin → Jugadores):
  - Admins y superadmin también pueden marcarse a sí mismos desde **Mi perfil** (sección "MI AUSENCIA", visible solo para esos roles).
  - Desde 2026-09-18 vive dentro del modal de **Editar**, no en un botón ✈️ suelto en la fila. Por eso **"Editar" se muestra ahora también para admins y superadmins**: es lo único que se les puede hacer, y sin eso un admin no podría marcarle la ausencia a otro. Dentro del modal, a un target privilegiado solo se le pinta la ausencia — uniforme, email, contraseña, suspender y eliminar quedan ocultos porque el API ya los rechaza con `ERR_PRIVILEGED`.
  - **Solo la marca un admin o superadmin.** Si la marcara el jugador, cualquiera protegería su rating a gusto. El cliente no puede escribir en `profiles`.
  - Rango de fechas: desde el día en que se marca, hasta la fecha que elige el admin (máximo 90 días). Así, recalcular un partido viejo no la aplica hacia atrás.
  - Mientras está activa: no resta por no inscribirse (motivo `ausente` en `rating_events`), no llegan avisos de apertura ni de cupos, y **el jugador no puede inscribirse solo**.
  - Si juega igual (un admin lo agrega), el partido cuenta completo. La ausencia nunca protege de perder.
  - Nota: se tocó `lib/rating.ts` (área del cloud) solo para esta exención, en la rama "no jugó".
- **Lista de jugadores del panel** (`TabJugadores`, rehecha 2026-09-25): tarjetas sin botones. La fila entera abre/cierra y ahí aparece un único **"Ver ficha de X"**; **editar vive dentro de la ficha**, que es donde se ve a quién se le va a cambiar algo. Quitar los dos botones de cada renglón es lo que dejó espacio para un avatar de 52 px (antes 32), que es lo que de verdad identifica a alguien de un vistazo. **El rol no se escribe en la lista, se pinta**: la tarjeta entera lleva el color (barra lateral + fondo) — morado superadmin, naranja admin, verde jugador — y las etiquetas "SUPERADMIN"/"ADMIN" de 9 px salieron, porque decían lo mismo dos veces y le robaban la línea al nombre. Escrito aparece dentro de la ficha (Ver), que es donde se mira el detalle. Los colores viven en `lib/roles.ts` y los usan las dos pantallas: una tarjeta naranja que abriera una ficha morada sería peor que no tener color. El 👕 salió de la tarjeta (está en la ficha y en editar) y la 🔔 **solo se pinta cuando sí tiene avisos** — el 🔕 en treinta y siete filas era ruido: lo normal no necesita ícono, lo excepcional sí. Filtros arriba con su conteo: uniforme, avisos y orden por mayor puntaje (ese orden **ignora el rol** a propósito: la pregunta es quién juega mejor).
  - **`PerfilJugadorModal` pinta "Editar" también en el estado de error.** Sin eso, una ficha que no carga dejaba al admin sin ninguna forma de llegar a editar, porque la lista ya no tiene botón por fila.
- **Ver perfil de un jugador** (`components/admin/PerfilJugadorModal.tsx`, acción GET `perfil_jugador`): ficha de solo lectura en Admin → Jugadores. Partidos jugados, % de asistencia, reconocimientos agrupados por tipo, rating y tier, posiciones.
  - Los reconocimientos se agrupan con `agruparBadges()` de `lib/categorias`, **compartida con el perfil del jugador**. Las dos pantallas tenían su propia copia; que muestren lo mismo con código distinto es lo que se separa al primer cambio.
  - **No muestra el historial partido por partido, a propósito.** Se probó y se descartó: lo que pasó ya pasó y el rating lo resume. Lo que sirve es el estado presente, en una sola frase — "No juega hace 45 días (20 partidos) · 5 faltas seguidas, ya le está restando" o "🔥 7 partidos seguidos". El cálculo vive en `lib/asistencia.ts`, que es puro y por eso se puede verificar con un script suelto. **No hay tests en el repo** — se decidió (2026-09-27) no montarlos por ahora, así que lo que se verifique en una sesión se verifica de nuevo en la siguiente.
  - El aviso de faltas usa el `rating_faltas_gap` del club, así que dice cuántas le faltan para que empiece a costarle. Sin ese número, "2 faltas seguidas" no le dice nada al admin.
- **Cerrar la votación a mano avisa primero** (2026-09-23): el diálogo dice qué día se cierra sola (`cierreAutomatico()` en `lib/reconocimientos.ts`, que replica la regla del cron) y cuánta gente falta por votar. El admin veía el botón y asumía que si no lo tocaba no pasaba nada; cerrar temprano reparte los reconocimientos con menos votos de los que iba a haber.
- **La votación dura la misma noche del partido** (2026-09-28, antes D+2). Abre al terminar el partido (~8 PM) y el cron la cierra en el tic de las **00:00 del día siguiente**. Se acortó a petición del club: con dos días de por medio "perdía la gracia" — se votaba sobre un partido que ya nadie tenía fresco. La regla vive en `cierreAutomatico()` (`lib/reconocimientos.ts`) y en `api/cron/notificaciones`; las dos tienen que decir lo mismo.
  - **También cierra apenas votan todos los confirmados**, sin esperar a medianoche. Solo cuenta inscritos confirmados: los invitados no tienen cuenta y no votan. Ese bloque solo corre el día del partido — hace tres consultas por minuto por partido abierto, y dejarlo suelto sondearía todo el día siguiente una votación ya cerrada.
  - Los dos caminos de cierre pasan por **una sola función** (`cerrarVotacion` en el cron), con el `update` condicionado a que siga abierta. Con dos copias, la primera vez que se toque una el otro camino empieza a dejar partidos sin rating aplicado y nadie se entera.
  - **El cierre por plazo solo dispara antes de las 6 AM.** No es decorativo: un admin que marque el partido como jugado al día siguiente abre las votaciones, y sin ese límite el cron se las cerraría al minuto, dejando a todos sin votar.
  - La **red de seguridad** que reabre un partido jugado cuya apertura falló se movió al mismo día del partido. En D+1 abriría algo que el cierre mata en el tic siguiente.
- **Los invitados dependen de quien los trae** (2026-10-27): alguien descubrió el atajo de inscribirse, meter un invitado y salirse para dejarlo jugando. Ahora (`cancelarInvitadosDe()` en `lib/invitados.ts`) **cuando un jugador sale de un partido se borran sus invitados de ese partido**, en espera o confirmados: al bajarse solo, al sacarlo un admin (`remover_partido`), al banearlo y al eliminarlo. Cada invitado confirmado que se va libera un cupo y se corre `promover_espera` una vez por cupo, y después `sincronizarAlineacion` si había equipos. El aviso de "liberar tu cupo" nombra a los invitados que se van. Además `POST /api/invitados` exige que quien invita **esté inscrito en ese partido** (confirmado o en espera): la pantalla ya escondía el formulario, pero el endpoint no lo revisaba. `mover_espera` (admin pasa a alguien a espera) **no** toca sus invitados: sigue inscrito.
- **Wrapped quitado en `staging`** (2026-12-28, a pedido): pantalla, API, banner, módulo y ajustes. Producción lo conserva hasta que `staging` llegue a `main`. Para recuperarlo: `git log -- src/app/wrapped`. Las filas `usar_wrapped`/`wrapped_publico` de `app_settings` quedan, nadie las lee.
- **Con los equipos confirmados la lista no se mueve sola** (2026-11-10). La prioridad por uniforme (`POST /api/inscripciones`: si está lleno y llega alguien con uniforme, sale el último confirmado sin uniforme) **solo aplica antes de confirmar equipos**. Pasó a las 6 PM con la alineación enviada: entró juli9 y sacó a urresti11, que ya tenía equipo. Desde `partidos.equipos_confirmados` el que llega va a la espera, tenga uniforme o no; la lista solo cambia si alguien se sale (entra el primero de la espera a su lugar, `lib/alineacion.ts`).
- **Corregir un partido ya jugado desde el panel** (2026-11-04): Admin → Historial → partido → "⇄ Equipo" mueve a un confirmado de equipo (o lo deja sin equipo) y **recalcula solo** el puntaje del partido (`cambiar_equipo_jugador`). "↻ Recalcular puntaje" (`recalcular_partido`) deshace y recalcula con los datos de ahora; hace falta después de agregar o quitar a alguien, que no recalcula solo. Antes estas dos cosas solo se podían con SQL.
- **"Salir" vive en Mi perfil** (2026-11-02), al final, como "Cerrar sesión". En la barra del inicio quedaba pegado al avatar a 28 px y un toque fallido sacaba a la persona. La barra quedó: nombre del club · ADMIN (si aplica) · 🔔 solo icono (si faltan permisos) · avatar, todo de 44 px.
- **Grises y bordes** (2026-11-02): `--text-dim` #8a8a8a (5.5:1; era #666), `--border` #2e2e2e (solo separa tarjetas), `--border-light` #6b6b6b = contorno de **controles** (3:1, para que un campo se vea como campo). Un control nuevo usa `--border-light`, no `--border`. `.btn-primary:disabled` es gris, no verde apagado.
- **Recordatorio de votación** (cron, **10 PM del mismo día del partido** — dos horas después de que abren y dos antes de que cierren): push **y** email a los confirmados que todavía no han entregado evaluación. No sale si la votación ya llegó a `reco_min_votantes` — si hay quórum nadie va a perder puntaje y no hay por qué molestar. Bandera `partidos.notif_votar_sent` para que no se repita cada minuto. Todo el bloque va en try/catch: si falta `20260919_recordatorio_votar.sql` no manda nada y el resto del cron sigue igual.
  - **La ventana de votación es más corta de lo que suena:** abren al cerrar el partido (~1 h después del pito) y el cron las cierra cuando la fecha queda dos días atrás, o sea en el tic de las **00:00 del día D+2**. Para un partido del martes: abren martes ~8 PM, cierran jueves a medianoche. En la práctica se vota "hasta que se acabe el miércoles".
- **Progreso de votación** (Admin → Historial, acción GET `progreso_votaciones`): barra + "8 de 14 han votado" junto al botón de cerrar, y "votaron" cuando ya cerró. Va por el servidor porque el cliente ya no puede leer `votos_reconocimiento` ni `player_thumbs` — quedaron sin políticas para que los votos sean anónimos de verdad. Un jugador cuenta una sola vez aunque haya mandado votos y pulgares.
  - **Nació mal y se corrigió el 2026-09-20:** decía "2 de 14 votaron" en partidos donde la tarjeta mostraba reconocimientos de 7 y 8 votos. No era desacuerdo entre dos conteos, era uno solo mal leído — las tres lecturas no paginaban y PostgREST las cortaba en 1000 filas (ver la trampa en §2). El denominador salía bien porque `inscripciones` cabía; el numerador no. Ahora las tres van por `leerTodo()`.
- **Foto del partido: recorte 16:9 obligatorio** (`lib/imagen.ts`, `components/admin/RecorteFotoModal.tsx`, desde 2026-09-21). Al elegir la foto se abre un recortador con el encuadre más grande que quepa ya puesto — un toque en "Usar así" y listo; quien quiera arrastra y hace pinza. Sale **1280×720 en WebP, ~60 KB** contra los ~1–4 MB de antes (medido: 15× menos). Los dos sitios que suben foto (`CierrePartidoCard` y `TabHistorial`) pasan por el mismo modal.
  - **1280 y no 1024:** un celular tiene ~390 px CSS pero DPR 3, o sea ~1170 físicos. A 1024 la foto se vería escalada hacia arriba. La diferencia son ~30 KB por foto.
  - **WebP y no AVIF:** `canvas.toBlob('image/avif')` NO existe como encoder en Chrome ni Safari — verificado en Chromium, devuelve `image/png` en silencio. Por eso el código no se fía de que `toBlob` haya dado algo y **comprueba el `type` del blob**, con caída a JPEG. AVIF necesitaría un encoder WASM de ~1 MB.
  - **Trampa EXIF:** las fotos de celular traen bandera de rotación y los píxeles sin rotar. Se decodifica con `createImageBitmap(file, { imageOrientation: 'from-image' })`, que además es lo que mantiene las coordenadas del recorte en el mismo espacio que vio el usuario. Sin eso la foto sale acostada 90° o el recorte sale corrido. Probado en Chromium con un JPEG de orientación 6 hecho a mano.
  - **El servidor no se fía del cliente:** `api/admin/foto` bajó de 8 MB a **3 MB**. No baja a 2 para que un cliente con caché vieja alcance a terminar su subida; el mensaje de error le dice que recargue.
  - **Fuga tapada:** el nombre lleva timestamp, así que `upsert` nunca reemplazaba nada y cada resubida dejaba la anterior ocupando espacio para siempre. Ahora, después de guardar la nueva, se borran las demás de esa carpeta — lo que además limpia las huérfanas viejas a medida que se resuben. El borrado va en try/catch: que falle no invalida la subida.
  - **La limpieza conserva la foto que `partidos.foto_url` apunta AHORA**, releída de la base, no la que subió esa petición (`sobrantes()` en `lib/fotosStorage.ts`). Con dos admins subiendo al mismo partido a la vez, quedarse con "la mía" hacía que el perdedor de la carrera borrara la foto del ganador y dejara la tarjeta apuntando a un archivo inexistente. Si no hay URL vigente no se borra nada: sin saber cuál se queda, borrar es peor que dejar basura.
  - **`storage.list()` también corta, en 100, y 100 es además su valor por defecto.** Se pagina con `listarCarpeta()`. Subir el límite a un número grande habría sido el mismo error con otro número. Si una página falla, se lanza y no se borra nada — listar a medias y borrar "el resto" sería borrar archivos vivos.
  - Ambas funciones viven en `lib/fotosStorage.ts` y no en el `route.ts` porque **un archivo de ruta de Next solo puede exportar handlers y config**: cualquier otro export rompe el build, y sin exportarlas no se podían probar.
  - **La tarjeta usa `contain`, no `cover`**, dentro de una caja 16:9. Las fotos nuevas la llenan exacta; las viejas, con otra proporción, se ven completas. **`cover` está probado y descartado**: se renderizó una foto vertical real del club y recortaba a la altura del pecho — se perdían todas las caras. Eso no se ve leyendo el CSS, hay que mirarlo.
  - **Fondo desenfocado detrás** (2026-09-21): `contain` a secas dejaba dos vacíos negros enormes en las fotos verticales y parecía un error. Ahora la misma foto va detrás con `object-fit: cover`, `blur(24px) brightness(.45)` y `scale(1.15)` (el escalado evita que se vean los bordes del desenfoque). Una foto que ya viene 16:9 tapa el fondo entera, así que solo se nota en las viejas.
  - **"✂️ Reencuadrar"** en Admin → Historial, para arreglar de verdad una foto ya subida sin buscarla otra vez en el carrete: baja la actual con `fetch`, la mete al mismo recortador y sube el resultado. Se baja con `fetch` y no dibujando la `<img>`: una imagen de otro origen pintada en canvas lo contamina y `toBlob` revienta. El bucket es público y responde con CORS abierto. La vista previa del historial usa la misma caja 16:9 que el home, para que el admin vea ahí si hace falta reencuadrar.
- **Historial con filtros** (`/historial`, `api/historial`, `lib/historial.ts`, desde 2026-09-23): selector de jugador, año, resultado (ganó/perdió/empató) y comparación con otro jugador (juntos / en contra). El botón de entrada sigue donde estaba.
  - **Los datos salen de `rating_events`, no de una tabla nueva.** Ya es una fila por jugador y por partido, con `motivos` guardando `'jugó'`, `'ganó'`, `'perdió'`, `'empató'`, `'ausente'`. Es además **la misma fuente con la que se calculó el rating**: si el historial se construyera aparte, podría decir "ganaste 28" mientras el rating salió de otra cosa, y habría dos verdades.
  - **Todo el filtrado es de servidor.** La ficha ("28G-14P-5E") cuenta sobre TODO el filtro, no sobre la página cargada. Filtrar en el cliente lo paginado daría el mismo error que el "2 de 14 votaron".
  - **`rating_events.created_at` NO sirve para ordenar cronológicamente**: es cuándo se escribió el evento, y tras el recálculo completo son casi todos el mismo instante. Se ordena por `partidos.fecha`, y por eso la consulta va desde `partidos` con `rating_events!inner` embebido — PostgREST no ordena la tabla principal por una columna embebida.
  - **No se publica un porcentaje con menos de 5 partidos decididos** (`MIN_DECIDIDOS_PCT`). Medido sobre los datos reales del club (2026-09-23): un jugador con 0-1-2 saldría como **"0.0%"**, y en una pantalla que ve todo el club eso lo marca como el peor del grupo por tres partidos. Aun con 20 decididos el margen de error ronda **±10 puntos**, así que el porcentaje **nunca es un ranking**: el total del club dio 133 victorias contra 132 derrotas, o sea que casi toda la diferencia entre jugadores es ruido. Los conteos G-P-E se muestran siempre — son el dato crudo. El umbral está replicado en la consulta 6 de `auditoria_historial.sql`; si se cambia uno, cambiar el otro.
  - **Lo que no se puede saber se dice, no se disimula.** Quién ganó exige que hayan quedado guardados los equipos; donde no, el evento quedó solo con `'jugó'`. Eso se cuenta en `ficha.sin_datos` y el porcentaje se calcula **sobre los partidos decididos**, no sobre los jugados. Un 60% diluido por desconocidos sería un número falso. Herramienta para medir la cobertura: `supabase/auditoria_historial.sql`.
  - **Filtrar por resultado sin jugador no significa nada** (un partido no lo gana el club, lo gana un equipo): la UI no lo ofrece y el API lo rechaza con 400.
  - Sin migraciones: todas las tablas ya existían.
  - Las fotos de la lista van con `loading="lazy"`: 15 partidos con foto son ~1 MB de descarga, y el plan gratis da 5 GB/mes (ver §5.8).
- **Avatares: 256 px en WebP** (`recortarAvatar` en `lib/imagen.ts`, 2026-09-23). Antes se guardaban a 800 px en PNG con transparencia — **~500-700 KB por jugador para pintarlos a 32 px**. Con 38 miembros eso es la mitad del storage del plan gratis, y en la lista del panel se notaba: los avatares salían a medio cargar. Medido en Chromium: **518 KB → 20 KB, 26 veces menos**, conservando la transparencia del quitafondos.
  - El respaldo, si el navegador no escribe WebP, es **PNG y no JPEG**: JPEG no tiene canal alpha y rellenaría de negro el fondo que el quitafondos había quitado.
  - **Se escribe sobre el mismo objeto** (`<uid>/avatar.png`) aunque el contenido ya sea WebP. El navegador tiene `INSERT`/`UPDATE` sobre su carpeta pero **no `DELETE`** (ver `20260917_storage_limpiar_duplicadas.sql`): subirlo como `.webp` dejaría el `.png` viejo para siempre, y son ~26 MB que nadie podría borrar desde la app. Manda el content-type, no la extensión.
  - La recompresión de fotos viejas y el quitafondos se quitaron el 2026-12-28 (era código de otro dominio corriendo en el celular de la gente).
  - **"✂️ Reencuadrar" también en Mi Perfil**, sobre la foto que ya está subida: el encuadre es lo que más se falla y no tiene por qué obligar a subir la foto otra vez. Misma mecánica que el reencuadre de la foto del partido — `fetch` con `cache: 'reload'`, no pintar la `<img>` en el canvas.
  - **El avatar se recorta con guía circular** (`RecorteFotoModal` con `aspecto={1}` y `redondo`, 2026-09-23): lo que se ve dentro del círculo es exactamente lo que queda. Antes el recorte lo hacía `comprimirAvatar` al centro por su cuenta, así que a quien saliera a un lado de la foto le cortaba media cara. El modal es el mismo de la foto del partido, parametrizado — no hay dos recortadores que mantener.
  - `PlayerAvatar` cae al dorsal **también cuando la imagen falla al cargar** (`onError`). Antes quedaba un círculo vacío o el icono de imagen rota del navegador.
- **El pie muestra el hash del commit desplegado**, no `package.json`. `version` llevaba en 0.1.0 desde siempre porque nadie la sube a mano, así que no decía nada sobre qué está corriendo. Sale de `VERCEL_GIT_COMMIT_SHA` (7 caracteres); en local, que no existe, muestra `0.1.0-dev`.
- **Estándar de username: nombre de camiseta + número** (`pipes22`, `alexis16`, `guerrero44`). No es cosmético: **`lib/numeroCamiseta.ts` depende de él** para pintar el dorsal cuando alguien no tiene foto. Un jugador registrado sin número pierde su dorsal en toda la app y vuelve a la inicial. Al aprobar a alguien nuevo, revisar que el username siga el estándar.
  - **El username NO es clave de nada.** Inscripciones, votos, pulgares, reconocimientos y `rating_events` apuntan al uuid; el avatar vive en `<uuid>/avatar.png`. Solo se consulta por username en tres sitios y los tres son búsquedas, no vínculos: el resolver de login, el chequeo de disponibilidad al registrarse y el aviso de registro. **Por eso renombrar a alguien es seguro y no pierde historia** — y por eso "fusionar dos cuentas" casi nunca es la herramienta correcta: si la vieja no tiene datos, basta con renombrar la buena.
  - **Hay `UNIQUE (club_id, username)`**, así que para reusar un nombre hay que liberarlo antes.
  - **El panel de admin no puede renombrar a nadie**, a propósito (`editar_jugador` rechaza `username`). El único camino es que cada quien se renombre desde Mi Perfil, y solo con el ajuste `usuarios_pueden_cambiar_username` activo. Conviene volver a apagarlo después.
- **Lista de jugadores del panel, agrupada por equipo** (`ListaJugadores` en `TabHistorial`, 2026-09-23): rejilla compacta con avatar/dorsal, separada en 🤍 blancos / 🖤 negros / 💜 morados / sin equipo / en espera. Antes era una fila por persona con su propio `REMOVER`: catorce filas altas, catorce botones rojos para algo que casi nunca se hace (y fácil de tocar sin querer al desplazar), y el estado "confirmado" repetido catorce veces sin decir nada. Agregar y remover viven **abajo, en un solo control con dos modos**. El color de equipo sale de `equipo_jugadores` + `equipos`, que ya estaba guardado y no se estaba usando.
  - **`flex`, no `grid`** (corregido 2026-09-23): con una rejilla de columnas iguales, en pantalla ancha cada nombre se estiraba a un cuarto de la fila — mucho vacío alrededor de diez caracteres. Con `flex-wrap` cada ficha mide lo que mide su nombre.
  - **La foto no lleva tope de ancho.** Estaba capada a 340 px mientras la lista de nombres ocupaba el ancho completo: al revés de lo que conviene, porque la foto es lo único de esa pantalla que gana con el espacio.
  - **La foto va primero** en el panel, antes que los nombres y el marcador: es lo que el admin quiere ver al abrir un partido, y estaba de últimas.
  - **Las fichas llevan `maxWidth: 720`**, que es lo que fija cuántas caben por fila: con fichas de ~165 px salen cuatro, y con siete por equipo eso son dos líneas parejas (4+3) en vez de una fila larga cortada donde caiga.
  - **Agregar/remover arranca plegado**, los dos botones en gris; el selector aparece solo al tocar uno y vuelve a plegarse al retocarlo. Es una acción ocasional y no tiene por qué ocupar sitio cada vez.
  - **El día de la semana va en verde**: es lo que separa un partido del siguiente en una lista larga, y en gris se perdía.
  - **Con el marcador ya guardado, el formulario no se muestra**: sale el dato y un "editar" gris y chico. Dos campos grandes y un botón verde pedían clic para algo que ya estaba hecho. Sin resultado, el formulario sale directo — ahí sí es la acción que toca.
- **El dorsal sale del username** (`lib/numeroCamiseta.ts`, 2026-09-23). La convención del club es que el username termina en el número: `alexis16` → 16, `guerrero44` → 44. **No hay columna en la base y no hace falta.** `PlayerAvatar` lo usa cuando el jugador no tiene foto, en lugar de la inicial: había **cinco usernames que empiezan por "j"** (`jbravo30`, `juli9`, `jj21`, `jhonsito23`, `jsanchez17`), así que la inicial no distinguía a nadie. Quien no lleva número (`pipesolarte`) sigue viendo su inicial. Solo acepta una o dos cifras finales y mira la racha completa de dígitos, para que un `user2024` no se convierta en el "24". Sin lookbehind en la regex: no existen en Safari anterior a 16.4. Probado contra los 25 usernames reales.
- **Reconocimientos de la tarjeta, en rejilla** (`MatchResultCard`, 2026-09-23): emoji + avatar/dorsal + nombre + categoría + punto del color de equipo, en `grid` con `auto-fill minmax(150px, 1fr)`. Con cinco reconocimientos pasó de **282 px a 120 px** (medido en Chromium; a 320 px baja sola a una columna y da 204 px, sin scroll horizontal en ningún ancho).
  - **En un empate se muestran TODOS los ganadores, no "+1"** (2026-09-23): el empate es la gracia del asunto, y esconder a uno detrás de un contador se lee como si hubiera un solo ganador. Los avatares se superponen para ocupar poco.
  - **`minmax(215px)` y no 150**: a 150 se mochaban los nombres y las categorías ("mendieta…", "Mejor Porter…"), que es justo lo que hay que leer. Menos columnas pero enteras se lee mejor que muchas cortadas.
  - **Se conserva el nombre de la categoría a propósito.** Una versión de solo emojis medía 53 px, pero "La más perrota", "El salao" y "Tronco" son el chiste del grupo y con solo el icono la tarjeta era una adivinanza.
  - **El punto de equipo NO usa el color literal:** un punto negro sobre fondo negro no se ve. El "negro" va gris medio con anillo claro. Se vio al renderizarlo, no leyendo el CSS.
  - El color sale de `equipos.color` + `equipo_jugadores`, en **una** consulta para toda la página (`coloresPorJugador`), no una por partido.
  - `src/app/page.tsx` tenía su propia `interface Badge`, copia de `MatchBadge` que ya se había quedado sin `votos` ni `avatar_url`: cargaba datos que la tarjeta no veía. Ahora es `type Badge = MatchBadge`.
- **Empates en reconocimientos:** un empate arriba **se lo llevan todos los del tope**, no se desempata. Elegir "el primero" era una moneda al aire con cara de criterio. En la base eso son dos filas en `player_badges`, una por ganador, y la tarjeta del partido las repetía como si fueran dos categorías distintas ("La más perrota" dos veces, con nombres y votos distintos) — se leía como un error de conteo. Desde 2026-09-20 `MatchResultCard` agrupa por `badge_id` y lo dice: "hernan14 y danielb3 · 3 votos c/u · EMPATE". **El comportamiento no cambió, solo dejó de parecer un bug.**
- **Evaluaciones:** se abren una sola vez (`evaluaciones_ya_abiertas`) y se cierran solas a los 2 días.
- **Timezone:** todo en Colombia (UTC−5).
