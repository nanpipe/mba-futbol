# Perfil Jugador

> Barrido del 2026-12-27 sobre `dd55101`. Los números de línea son de ese commit. Las fallas que encontró se corrigieron después; al final está lo que sigue abierto.

Barrido funcional del código de la rama `staging` (2026-12-28). Todo sale de leer el código; no se ejecutó la app ni se consultó la base. Las rutas son relativas a `src/` salvo que se diga otra cosa.

## 1. Resumen

El jugador es un perfil con `profiles.role = 'player'` **en un club**. La misma persona (`profiles.user_id`) puede tener un perfil por club (`lib/miembro.ts:33`). Admin y superadmin usan estas mismas pantallas para jugar.

### Estados del perfil

| Estado | Cómo se llega | Qué puede |
|---|---|---|
| Sin sesión | No ha entrado | Ver el inicio con "Iniciar sesión / Registrarse", registrarse, recuperar clave o usuario |
| Pendiente (`aprobado = false`) | Registro o "Pedir unirme" | Solo `/clubes`. Las API responden 403 `pendiente` y la RLS no le muestra datos del club (`mis_clubes()` filtra por aprobado) |
| Aprobado | Un admin lo aprueba | Todo lo de este documento |
| Suspendido (`baneado`) | Un admin | Entra y consulta todo. No puede inscribirse. Al suspenderlo se borran sus inscripciones de hoy en adelante y sus invitados. Se libera solo al llegar `fecha_liberacion` |
| Ausente (`ausente_desde`/`ausente_hasta`) | Solo lo marca un admin | No puede inscribirse a partidos dentro del rango; no pierde puntaje por no inscribirse; no recibe avisos de apertura ni de cupos |
| Sin uniforme (`uniform = false`, el valor por defecto) | Estado inicial; solo un admin lo cambia | Con el módulo Uniforme prendido, **toda inscripción propia va a lista de espera** |

El **invitado** no tiene cuenta: es un nombre (y correo opcional) que un jugador inscrito agrega a un partido. No vota, no tiene puntaje y no necesita uniforme.

### No puede

Armar o confirmar equipos, crear o editar partidos, marcarse ausente, cambiar su uniforme, ver el fondo, escribir directo en la base (solo en su carpeta de avatares en Storage).

### Navegación

Menú inferior solo en `/`, `/puntaje`, `/historial`, `/perfil` (`components/MenuInferior.tsx:11-22`). Puntaje se oculta con `usar_rating` apagado. El middleware limita peticiones por IP y ruta (`middleware.ts:14-27`).

## 2. Pantallas

### `/` (inicio, `app/page.tsx`)

Siempre (con sesión): nombre del club (lleva a `/clubes` si tiene varios), "Panel" solo admins, campana si faltan permisos de push, aviso de instalar la app, versión al pie.

| Estado | Qué ve | Qué puede tocar |
|---|---|---|
| Sin partido futuro | "Inscripciones cerradas"; resultado del último partido | Ver resultado, votar si hay votación |
| Partido futuro, inscripción cerrada | Tiquete "Próximo partido", fecha de apertura y cuenta regresiva | Nada que inscribir |
| Inscripción abierta, no inscrito | Cupos "X de N", barra, lista de confirmados, espera e invitados | "Inscribirme" (o "Entrar a la lista de espera" si no quedan cupos). Si no tiene la app instalada, primero un aviso con espera |
| Inscrito y confirmado | "Estás adentro" | "Soltar cupo", agregar/quitar invitados |
| En espera | "Vas N.º en la espera. Te avisamos si entra un cupo." | "Salir", agregar/quitar invitados |
| Suspendido | "Estás suspendido" en lugar del botón | Nada de inscripción |
| Ausente | Igual que no inscrito (no hay aviso de ausencia) | Al tocar "Inscribirme" recibe el error 403 |
| Equipos armados (borrador o confirmados) | Selector "Convocatoria / Equipos". En Equipos: cancha, banca, "Eres titular en...", turnos de arco; rótulo de borrador si no están confirmados | Cambiar de vista y de equipo. En la vista Equipos no se muestran inscripción ni invitados |
| En juego (hora a hora + 1 h) | Etiqueta "En juego" | Sin inscribirse, sin cancelar, sin invitados en pantalla |
| Varios partidos abiertos | Selector de partido | Cambiar de partido |
| Votación abierta | Tarjeta "Falta tu voto" si fue confirmado en el último partido | "Votar" → `/evaluar/[id]` |
| Votación cerrada | Último partido: foto, marcador, reconocimientos, movimiento de puntaje (plegado) | Ir a `/puntaje` desde la tarjeta. La tarjeta se oculta el día de partido desde la hora promo |

### `/evaluar/[partido_id]`
Estados: cargando; votación cerrada o módulo apagado; "No participaste"; "¡Ya votaste!"; abierta (una categoría por pantalla, "Nadie se lo ganó", "Saltar", y al final pulgares); enviado. Solo confirmados.

### `/puntaje`
Puesto propio, tabla del club (aprobados no suspendidos), reglas vigentes y simulador. Con `usar_rating` apagado muestra el error "Tu club tiene esta función apagada".

### `/historial`
Partidos pasados con filtros: jugador, año, mes, resultado, "con/contra" otro jugador, ficha G-P-E, "cargar más".

### `/perfil` ("Yo")
Carné (puntaje, puesto, posiciones, foto), contadores Partidos/Ganados/Premios, tendencia, premios, y secciones plegadas: Mi foto, Mis invitados guardados, Mis posiciones, Nombre de usuario (solo lectura), Email, Contraseña. "Cambiar de club", "Cerrar sesión". Admins ven además "Mi ausencia" y "Panel del club".

### Acceso
`/login`, `/registro`, `/recuperar`, `/actualizar-password`, `/clubes`, `/<slug>` (entrada de cada club: pone la cookie, `middleware.ts:147-160`).

## 3. Capacidades

"Push/correo/registro" indica lo que dispara. "Módulo" indica el ajuste de `app_settings`; un ajuste no guardado significa prendido (`lib/modulos.ts:25-28`).

### Acceso y cuenta

**J-01. Registrarse en un club.** `/registro`. `supabase.auth.signUp` con `username` y `club_slug`; el trigger `handle_new_user` (`supabase/migrations/20261226_perfil_por_club.sql`) crea el perfil.
- Reglas: usuario mínimo 3 caracteres `[a-z0-9_]`, clave mínimo 8 (solo en el navegador), correo no usado, usuario único por club (`app/api/auth/resolver/route.ts:39`).
- Escribe: `auth.users`, `profiles` (role `player`, `aprobado=false`); luego `ip_registro` una sola vez (`app/api/auth/stamp-registro/route.ts:22`).
- Aviso a admins (`signup`) y registro `registro` (`app/api/notify/signup/route.ts:13`): máximo 1 por usuario al día, solo perfiles pendientes creados hace menos de 15 min.

**J-02. Pedir unirse a otro club con la misma cuenta.** `/clubes`. `POST /api/miembro` (`app/api/miembro/route.ts:81`).
- Reglas: sesión; enlace de club abierto (400); 5 por hora (429); usuario 3-30 (400); usuario ocupado (409); repetir la solicitud responde ok.
- Escribe `profiles` pendiente. Aviso `signup`, registro `registro`.

**J-03. Entrar con correo o usuario.** `/login`. Con correo, Supabase directo; con usuario, `POST /api/auth/resolver` `entrar` (`route.ts:49`).
- Reglas: 30 intentos / 15 min por IP; usuario repetido en varios clubes sin enlace de club → 409 "Usa tu correo"; fallo → 401 genérico; el correo no se devuelve.
- Registro `login` (`app/api/auth/log-login/route.ts:8`), solo perfiles con acceso.

**J-04. Recuperar contraseña.** `/recuperar` → `resolver` `recuperar`; enlace con `token_hash` por Resend; `/actualizar-password` la cambia y cierra sesión.
- Reglas: 5 por hora por valor; con correo inexistente responde ok; con usuario inexistente 404.

**J-05. Recuperar el nombre de usuario por correo.** `POST /api/auth/recuperar-usuario` (`route.ts:11`).
- Reglas: 5 / 15 min por IP; siempre ok; máximo 5 correos. Registro `recuperar_usuario` (sin `club_id` ni `user_id`, así que `logActivity` lo descarta).

**J-06. Cambiar de club.** `/clubes` y `/<slug>`. `GET /api/miembro` (`route.ts:23`) devuelve estado `ok|pendiente|sin_club|elegir`. Con varios clubes y sin cookie, las API responden 403 `elegir`.

**J-07. Cerrar sesión.** `/perfil` y `/clubes`. `supabase.auth.signOut()`. No borra la suscripción push.

**J-08. Cambiar correo.** `/perfil`. `supabase.auth.updateUser`; trigger `handle_user_email_change` lo copia a todos sus perfiles.

**J-09. Cambiar contraseña.** `/perfil`. Mínimo 8 y confirmación (solo navegador).

**J-10. Subir, recortar o reencuadrar su foto.** `/perfil`. Recorte circular, 256 px, sube a `avatars/<profiles.id>/avatar.png` y `PATCH /api/perfil` (`app/api/perfil/route.ts:74-93`).
- Reglas: imagen, máximo 20 MB; RLS de Storage limita a su carpeta; la URL debe ser del bucket propio, sin `%` (400).
- Registro `actualizar_perfil`.

**J-11. Elegir hasta 2 posiciones.** `/perfil`. `PATCH /api/perfil` (`route.ts:55-72`). 1 o 2 válidas (400). Escribe `posiciones`, `posicion`. Registro `actualizar_perfil`.

**J-12. Cambiar nombre de usuario (solo API).** `PATCH /api/perfil` (`route.ts:30-53`). Requiere `usuarios_pueden_cambiar_username = true` (403); 3-30, `[a-z0-9_]`; único en el club (409). **Ninguna pantalla lo llama**: `/perfil` dice que el nombre es permanente.

### Inscripción y lista de espera

**J-13. Inscribirse a un partido.** Inicio. `POST /api/inscripciones` (`app/api/inscripciones/route.ts:20`).
- Reglas, en orden: 20 por hora por IP (429) y 20 por minuto en el middleware; sesión y miembro del club; `aprobado` (403); no suspendido salvo ban vencido (403, `:45-54`); `partido_id` UUID (400); partido del club (404); no ausente en la fecha (403, `:73`); ventana abierta: desde `fecha - dias_antes_apertura` a `hora_apertura` (por defecto 2 días, 10:00) hasta la hora del partido (400, `lib/partidos.ts:33-55`); no inscrito ya (409).
- Cupos ocupados = inscripciones confirmadas + invitados confirmados (`:103-109`).
- Escribe `inscripciones` (`confirmado` o `espera` con `posicion_espera`).
- Avisa a admins (`inscripcion`), registro `inscripcion`.

**J-14. Prioridad por uniforme.** Parte de J-13 (`:111-214`). Módulo `usar_uniforme`.
- Apagado: todos cuentan como con uniforme.
- Prendido (o sin guardar): sin `profiles.uniform` → **siempre espera**, aunque haya cupos (`:138`).
- Con uniforme y cupo → confirmado. Si dos entran a la vez y se excede el cupo, el último confirmado pasa a espera #1 (`:145-174`).
- Con uniforme, lleno y equipos **no** confirmados → el confirmado sin uniforme más reciente pasa a espera #1 y entra el nuevo (`:179-201`). Registro `bumped_espera`; el desplazado no recibe aviso.
- Con equipos confirmados nadie es desplazado: va a la espera.
- Los invitados no se evalúan por uniforme.
- El jugador **no puede ver ni declarar** su uniforme; solo `accion: toggle_uniform` del panel (`app/api/admin/route.ts:1162`), que rechaza objetivos admin/superadmin.

**J-15. Ver la lista y su posición.** Inicio. Lectura directa con RLS de `inscripciones` e `invitados` (`app/page.tsx:187-224`). La posición mostrada es el orden secuencial en la lista, no `posicion_espera`.

**J-16. Cancelar su inscripción o salir de la espera.** Inicio. `DELETE /api/inscripciones` (`route.ts:218`).
- Reglas: miembro con acceso; UUID (400); estar inscrito (404). La pantalla pide confirmación y oculta el botón desde la hora del partido; **el API no revisa hora, fecha ni estado del partido**.
- Escribe: borra la inscripción y todos sus invitados de ese partido; llama `promover_espera` una vez por cupo liberado (jugador confirmado + invitados confirmados); sincroniza alineación.
- Avisa a admins (`baja`), registro `baja_partido`.

**J-17. Ser promovido desde la espera.** Función SQL `promover_espera`: confirma al primero por `posicion_espera`, sin mirar uniforme, suspensión ni ausencia.
- Se llama al cancelar alguien (J-16) y en acciones de admin (remover, suspender, eliminar).
- La función no encola en `notificaciones_pendientes`; en el código solo la promoción manual del admin lo hace (`app/api/admin/route.ts:780`). Ver sospecha 3.

**J-18. Recibir aviso de promoción** (cuando hay fila en `notificaciones_pendientes`). `app/api/notify/route.ts:10` (secreto interno) y el drenado del cron. Correo + push "¡Entraste al partido!". Registro `notif_promovido`. No consulta `promovido_email`/`promovido_push`.

**J-19. Entrar a un equipo ya armado al reemplazar a alguien.** `lib/alineacion.ts:30` en adelante. El que entra ocupa el lugar del que salió. Push "Cambio en la alineación" solo con equipos confirmados.

### Invitados (módulo `usar_invitados`)

Apagado: sin formulario, sin sección de guardados; el inicio solo muestra invitados ya confirmados (`app/page.tsx:553-556`).

**J-20. Agregar invitado.** Inicio, botón "+ Invitado". `POST /api/invitados` (`app/api/invitados/route.ts:14`).
- Reglas: módulo (403); `aprobado` (403); nombre 2-80 de una línea (400); correo válido si viene (400); ventana abierta (400); quien invita inscrito, confirmado **o en espera** (403, `:59-70`); máximo `max_invitados` por partido, por defecto 3, 0-10 (400).
- Escribe `invitados` en `espera`. Con "Guardar" hace upsert en `invitados_guardados`. Registro `alta_invitado`. Sin push ni aviso a admins.
- No revisa suspensión ni ausencia directamente (depende de estar inscrito).

**J-21. Quitar un invitado propio.** `DELETE /api/invitados` (`route.ts:125`). Solo el dueño (o admin), mismo club (403/404). No revisa hora ni módulo, **no promueve a nadie ni sincroniza equipos**. Registro `baja_invitado`.

**J-22. Libreta de invitados guardados.** `/perfil` y selector en el inicio. `GET/POST/PATCH/DELETE /api/invitados-guardados` (`route.ts:30,45,85,116`).
- Reglas: aprobado (401), módulo (403), máximo 30, nombre único (409), solo los propios (404).

**J-23. Entrada automática de invitados.** Cron (`app/api/cron/notificaciones/route.ts`, bloque "Invitee promotion"). El día del partido, desde `hora_promo_invitados` (por defecto 2 PM), confirma invitados en orden mientras `cupos_total - confirmados - invitados confirmados > 0`. Push y correo a quien invitó, correo al invitado si dejó uno, una sola vez (`lib/invitados.ts:22-99`). No consulta `invitado_email`/`notif_invitados`.

### Equipos, votación y resultados

**J-24. Ver equipos y su lugar.** Inicio. `GET /api/equipos?partido_id=` (`app/api/equipos/route.ts:15`). Cualquier miembro con acceso, del club; incluye borradores y el campo `habilidad` de cada jugador.

**J-25. Abrir la votación.** `GET /api/evaluaciones` (`app/api/evaluaciones/route.ts:127`). Módulo `usar_votacion` (403 `modulo_apagado`); partido del club (404); haber sido confirmado (403). Devuelve compañeros, categorías, progreso, quórum.

**J-26. Enviar votos.** `POST /api/evaluaciones` (`route.ts:285`).
- Reglas: 10 por hora **por IP** (429); módulo; votación abierta (403); confirmado (403); no haber votado (409); categoría válida del club, una por categoría; no votarse a sí mismo; votado confirmado; "Nadie se lo ganó" se guarda con `votado_id` nulo; al menos una evaluación (400).
- Escribe `votos_reconocimiento`, `player_thumbs`. Registro `enviar_votos`.
- Si ya votaron todos los confirmados: cierra, reparte reconocimientos, aplica puntaje (`:413-434`).

**J-27. Dar pulgares.** Parte de J-26. Módulo `usar_pulgares` (apagado: se ignoran y no se muestra el paso). Valor 1 o -1, uno por compañero; "neutral" no se envía.

**J-28. Ver resultados de la votación.** `/evaluar/[id]` e inicio. Ganadores, votos, categorías sin asignar y motivo.

**J-29. Ver el último partido.** Inicio (`app/page.tsx:250-321, 521-546`). Foto, marcador, reconocimientos, puntos de color de equipo, movimiento de puntaje. Lectura directa de `partidos`, `player_badges`, `rating_events`, `equipo_jugadores`.

**J-30. Historial con filtros.** `GET /api/historial` (`app/api/historial/route.ts:125`). Club tomado del perfil; valida UUID, fechas, resultado, relación; resultado y rival exigen jugador (400). Con `usar_rating` apagado no devuelve movimientos (`:93`).

**J-31. Puntaje, tabla, reglas y simulador.** `GET /api/puntaje` (`app/api/puntaje/route.ts:24`). Módulo `usar_rating` (403). Tabla de aprobados no suspendidos; sus últimos 10 movimientos.

**J-32. Ver su carné y estadísticas.** `/perfil`. Partidos (inscripciones confirmadas), ganados (ficha de historial), premios (ocultos con votación apagada), puntaje y tendencia (ocultos con rating apagado).

### Avisos e instalación

**J-33. Activar notificaciones push.** Inicio (campana). `POST /api/push/subscribe` (`app/api/push/subscribe/route.ts:26`). 10 por hora por perfil; solo hosts de push conocidos (400). Upsert en `push_subscriptions`; se renueva sola cada 7 días. Aviso a admins `avisos_activados` la primera vez.

**J-34. Desactivar la suscripción (solo API).** `DELETE /api/push/subscribe` (`route.ts:74`). Ninguna pantalla lo llama.

**J-35. Instalar la app.** `components/InstallGate.tsx`: pantalla una vez por sesión, banner y aviso previo a inscribirse. Nunca bloquea.

## 4. Automatismos que le afectan

Cron `GET /api/cron/notificaciones` (cada minuto, `Authorization: Bearer CRON_SECRET`).

| Qué | Cuándo | A quién | Canal / ajuste |
|---|---|---|---|
| Partidos semanales | continuo | crea los de las próximas semanas | `partidos_recurrentes` |
| Fin de suspensión | fecha de liberación | suspendidos | registro `auto_liberar_ban` |
| Apertura | 5 min antes de abrir o la hora puesta a mano | aprobados, no suspendidos, no ausentes (el correo excluye `role=admin`) | `notif_apertura`, `email_apertura` |
| Recordatorio | 9 h antes o a mano | confirmados | `notif_recordatorio`, `email_recordatorio` |
| Día antes | víspera, si la apertura no es ese mismo día | confirmados | push, `notif_dia_antes` |
| Cupos libres | día del partido, una vez | no inscritos | push, `notif_cupos`; no resta invitados confirmados |
| Invitados | desde hora promo | ver J-23 | `usar_invitados` |
| Cierre del partido | hora + 1 h | con confirmados ≥ cupos - 1: jugado y abre votación; si no, pregunta a admins | `evaluaciones_push/email` |
| Recordatorio de voto | 10 PM del día | confirmados sin votar, si no hay quórum | `recordatorio_votar_*` |
| Cierre de votación | 00:00 del día siguiente (antes de las 6 AM), o todos votaron, o al abrirse otro aviso de apertura | — | reparte premios y aplica puntaje |
| Promociones pendientes | cada tic | ver J-18 | — |

**Puntaje** (`lib/rating.ts`, `lib/puntaje.ts`, módulo `usar_rating`): base 3.0, rango 1 a 5, se aplica una vez por partido con resultado y votación cerrada. Suman o restan resultado, reconocimientos y pulgares; resta no votar (si está configurado) y faltar varias veces seguidas (solo con `usar_faltas`). Jugar no suma; quien queda en espera está exento; la ausencia solo perdona la falta.

**Reconocimientos:** quórum por `reco_min_votos`, `reco_min_votantes`, `reco_min_ganador`; empates premian a todos.

## 5. Límites y extensiones

- Uniforme: el jugador no lo declara; lo marca un admin. Si por eso queda en espera, se le dice.
- Al cerrar sesión, ese celular deja de recibir avisos.
- Inscrito, puede agregar el partido a su calendario, y ve qué camiseta llevar si se juega sin petos.
- Goles: por partido en Historia, su total del año en Yo y la tabla de goleadores en Puntaje.
- `/ayuda`: "Cómo funciona", con las funciones que su club tiene prendidas.
- Cambio de nombre de usuario y baja de push: API lista, sin pantalla.
- No hay preferencias de avisos por jugador; los canales son por club.
- El invitado no tiene forma de cancelar ni de ver su estado; solo recibe un correo.
- No hay pantalla para pedir ausencia: la pone el admin.
- No hay opción para que el jugador salga de un club o borre su cuenta.
- Configurable por club: `usar_invitados`, `usar_uniforme`, `usar_votacion`, `usar_pulgares`, `usar_rating`, `max_invitados`, `hora_promo_invitados`, cupos y horarios, quórum, pulgares por escalón, faltas, castigo por no votar, categorías, colores, canales de aviso. Un club nuevo nace con uniforme apagado.

## 6. Lo que sigue abierto

- **Uniforme:** el jugador no lo declara; lo marca un admin. Si queda en espera por eso, ahora se le dice. Con cupos libres sigue en espera hasta que un admin le dé cupo o se libere un puesto.
- "Falta tu voto" sigue saliendo después de votar, hasta que cierre la votación.
- Cerrar sesión no quita los avisos de ese celular.
- El invitado no puede cancelar ni ver su estado; solo recibe un correo.
