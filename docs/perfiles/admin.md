# Perfil Admin: barrido funcional

> Barrido del 2026-12-27 sobre `dd55101`. Los números de línea son de ese commit. Las fallas que encontró se corrigieron después; al final está lo que sigue abierto.

Rama `staging`, leído del código (no se ejecutó nada ni se consultó ninguna base). Lo que no se pudo confirmar va marcado "sin confirmar".

Abreviaturas: **R** = `src/app/api/admin/route.ts`; **Eq** = `src/app/api/equipos/route.ts`; **Ev** = `src/app/api/evaluaciones/route.ts`; **Inv** = `src/app/api/invitados/route.ts`; **tabs/** = `src/components/admin/tabs/`.

## 1. Resumen

Admin es un perfil (`profiles.role = 'admin'`) dentro de UN club. La misma persona puede ser admin en un club y jugador en otro (`src/lib/miembro.ts`).

**Puede:** aprobar y rechazar solicitudes; suspender y liberar jugadores; crear, editar, borrar y repetir partidos; mover inscritos, espera e invitados; armar, confirmar y borrar equipos; responder si se jugó, poner marcador y foto; abrir, cerrar y reabrir votaciones; quitar reconocimientos; recalcular el puntaje de un partido; llevar el fondo; mandar avisos push; cambiar parte de la configuración; leer la actividad de 10 días.

**No puede (lo impide el servidor, no solo la pantalla):**

| Solo superadmin | Dónde se impide |
|---|---|
| Eliminar jugador, enviar recuperación de contraseña, recalcular todos los ratings, guardar colores, disparar el cron | R:47 y R:496 |
| Prender/apagar módulos, nombre y ciudad del club | R:1662-1665 |
| Configuración de juego (`GAME_CONFIG_KEYS`) | R:1687-1690 |
| Listar y recomprimir avatares | R:280-282; `src/app/api/admin/avatar/route.ts:47` |
| Suspender, rechazar, eliminar, cambiar uniforme o enviar recuperación a otro admin/superadmin | R:55 (`ERR_PRIVILEGED`): R:525, R:542, R:583, R:1139, R:1167 |

Ninguna acción de `/api/admin` cambia roles. Asignar superadmin es de la plataforma (`src/app/api/plataforma/route.ts:106-130`).

Ojo: la frontera "eliminar jugador" se puede saltar con `rechazar_jugador` (ver S-01).

**Reglas comunes a todas las rutas de admin** (no se repiten abajo):
- `miembroActual(req, { rol: 'admin' })`: sesión (401), perfil en el club activo (403), aprobado o rol privilegiado, rol `admin` o `superadmin` (403). No mira `baneado` (`src/lib/miembro.ts:27-59`).
- El club sale del perfil, no del cuerpo. Se usa la llave de servicio (salta RLS), así que cada ruta filtra o verifica `club_id`.
- `src/middleware.ts`: origen permitido y 60 pedidos/min por IP en `/api/admin`; 5/min en `/api/push/test`.
- El panel redirige a `/` a quien no sea admin o superadmin (`src/app/admin/page.tsx:90-99`); es comodidad, la protección es la del servidor.
- Módulos: apagados devuelven 403 `modulo_apagado` (R:48-53, R:501). Ajuste sin guardar = prendido (`src/lib/modulos.ts`). Apagar no borra datos.
- `HANDOFF.md` dice que en producción quedan solo políticas RLS de lectura; los SQL del repo todavía contienen políticas viejas de escritura que migraciones posteriores quitan. No se verificó contra la base.

## 2. Pantallas del panel

Entrada: botón "Panel" en el inicio (`src/app/page.tsx:613`) y fila en Yo (`src/app/perfil/page.tsx:455`). Menú inferior: **Partido, Equipos, Jugadores, Club** (con contador de pendientes en Jugadores). Arriba: "Inicio" y, dentro de Club, flecha de volver. Los mensajes de resultado duran 4 s.

### Partido (`admin/page.tsx`, `CierrePartidoCard.tsx`, `tabs/TabPartidos.tsx`)
- Tarjeta "¿Se jugó el partido?" (también en el inicio): "Sí, se jugó", "No se jugó", marcador, foto con recorte, "Guardar resultado", "En realidad no se jugó".
- Fila "N personas quieren entrar" que lleva a Jugadores.
- Etapas del próximo partido: Inscripciones (N de cupos), Equipos (lleva a Equipos), Partido (hora), Votación (si el módulo está prendido). Solo Equipos es tocable.
- "Próximos partidos" (máximo 8, `admin/page.tsx:74`): "+ Nuevo" y una tarjeta plegable por partido con cupos, espera y hora del aviso. Abierta: Editar, Avisos, Eliminar, "Dejar de repetir" (si es de una serie), horas de apertura y recordatorio.
- Inscritos: "Forzar notif apertura" (mientras no se haya enviado), "+ Agregar jugador", por fila "En espera" / "Promover" / "Remover", invitados con "Remover" / "Confirmar", "Copiar lista".
- Modales: nuevo partido (tipo, fecha, hora, apertura, días antes, cupos, lugar, repetir), editar, promover con intercambio, agregar jugador (confirmado/espera).

### Equipos (`tabs/TabEquipos.tsx`)
- Selector de partido (los próximos; abre el primero solo).
- "Faltan N por repartir" con un botón por equipo.
- Selector Blanco/Negro(/Morado), promedio de puntaje, contador de titulares (5 a 11), formaciones predefinidas u "Otra" (defensas, medios, delanteros), cancha (dos toques intercambian), "Pasar a X" / "Sacar", "Portero fijo", banca.
- "Sortear titulares y banca", "Cambiar colores" (no en minitorneo), "Guardar borrador / Guardar cambios", "Confirmar y avisar", "Borrar los equipos".
- Plegables "Marcador" y "Votación" (Abrir, Reabrir, Cerrar y calcular badges).

### Jugadores (`tabs/TabJugadores.tsx`, `PerfilJugadorModal.tsx`)
- Arriba (puesto por `admin/page.tsx`): "Quieren entrar" con correo, fecha e IP; Aceptar / Rechazar.
- Suspendidos: Editar, Liberar.
- Activos: filtros Uniforme, Avisos, Mayor puntaje, limpiar. Cada fila abre "Ver ficha".
- Ficha: partidos, asistencia, reconocimientos, puntaje, estado (racha, faltas, ausente), posiciones (solo lectura); Editar, Cerrar.
- Editar: ausencia ("Marcar ausente" / "Volvió"), uniforme (no para admins), Suspender (razón, fecha). Solo superadmin: recuperación de contraseña y eliminar (escribiendo el usuario).

### Club (lista, `admin/page.tsx:32-38`)
- **Fondo** (solo con `usar_fondo`, `tabs/TabFondo.tsx`): saldo, recaudado, gastado, ajustes, "¿De dónde sale?", avisos de partidos sin registrar y por cobrar. Vistas Saldo (movimientos, borrar), Partidos (se recogió / no se recogió / pendiente, monto, quién, nota), Gastos (Gasto, Ajuste), Ranking.
- **Mandar un aviso** (`tabs/TabNotifs.tsx`): destinatarios (Todos, Admins, Confirmados, Espera, Todos del partido, Individual), partido o jugador, título, mensaje, "Enviar". Listas informativas.
- **Partidos jugados** (`tabs/TabHistorial.tsx`, últimos 30): Refrescar; insignias con "×"; foto (subir, reencuadrar); jugadores por equipo con Agregar / Remover / Equipo; "Recalcular puntaje"; "Marcar como jugado"; marcador (con "editar"); votación (progreso, cerrar, abrir).
- **Configuración** (`tabs/TabAjustes.tsx`), cuatro vistas:
  - *Club*: Módulos (solo superadmin); nombre y ciudad (deshabilitados para admin); "Jugadores editan su usuario"; hora de promoción de invitados; aporte del fondo; colores (solo superadmin); ubicaciones.
  - *Puntaje*: insignias, rangos, quórum, pulgares por escalón, faltas, castigo por no votar y fecha; solo superadmin: recalcular ratings, recomprimir avatares, configuración de juego (cupos, invitados por jugador, horas, días antes).
  - *Avisos*: matriz correo/push por evento.
  - *Revisar*: correo de prueba, notificación de prueba, disparar cron (superadmin), texto del horario del cron.
- **Actividad** (`tabs/TabLog.tsx`): búsqueda, filtros, refrescar; usuario, IP, acción y detalles.

## 3. Capacidades

Todo "registra X" es una fila en `activity_log` (`src/lib/activityLog.ts`).

### Jugadores

**A-01. Ver la lista de jugadores del club.** UI: Jugadores. GET `jugadores`, R:145-160. Paginado; error 500 si falla una página. Devuelve correo, IP de registro, ban, ausencia, puntaje.

**A-02. Ver quién tiene push activado.** UI: campana y filtro Avisos. GET `push_subs`, R:162-169. Lee `push_subscriptions` del club.

**A-03. Ver la ficha de un jugador.** GET `perfil_jugador`, R:200-272. `player_id` uuid (400), del club (404). Asistencia sobre partidos no marcados como no jugados desde su alta. No escribe. La pantalla oculta puntaje/reconocimientos según `usar_rating`/`usar_votacion`.

**A-04. Aprobar una solicitud.** Jugadores, "Aceptar". POST `aprobar_jugador`, R:505-515. Uuid; update `profiles.aprobado=true` con filtro de club. No comprueba que exista (responde ok igual). Registra `aprobar_jugador`. Sin aviso al jugador.

**A-05. Rechazar una solicitud (borra el perfil).** "Rechazar" con confirmación. POST `rechazar_jugador`, R:518-531. 404 si no es del club; 403 si es admin/superadmin. `borrarPerfil` (R:67-79): borra `profiles` y, si la persona no tiene otro perfil ni es operador, su cuenta de Auth. Registra `rechazar_jugador`. No exige `aprobado=false` (S-01).

**A-06. Suspender.** Editar, "Suspender jugador". POST `banear`, R:571-616. Del club (404), no privilegiado (403), razón hasta 300 (si no, "Multa pendiente"), fecha válida o indefinido. Escribe `baneado, fecha_ban, fecha_liberacion, razon_ban`; borra sus inscripciones con fecha >= hoy (UTC), cancela sus invitados, `promover_espera` y llama `/api/notify`. Registra `banear`. El cron libera al vencer la fecha (`cron/notificaciones/route.ts:225-250`).

**A-07. Liberar suspensión.** "Liberar" (sin confirmación). POST `liberar`, R:619-632. Limpia los cuatro campos. Registra `liberar_ban`. No devuelve inscripciones.

**A-08. Cambiar la marca de uniforme.** Editar. POST `toggle_uniform`, R:1162-1173. No a admins/superadmins. Invierte `profiles.uniform`. Registra `toggle_uniform`. Efecto: con `usar_uniforme` prendido, sin uniforme toda inscripción propia va a espera (`src/app/api/inscripciones/route.ts:112-145`). La acción no exige el módulo (solo la pantalla lo oculta).

**A-09. Marcar o quitar ausencia.** Editar (también a admins) y en Yo para sí mismo (`perfil/page.tsx:134-152`). POST `marcar_ausencia`, R:1181-1216. `hasta` entre hoy y hoy+90 (400); vacío la quita; extender conserva el inicio. Escribe `ausente_desde/hasta`. Registra `marcar_ausencia` / `quitar_ausencia`. Efectos: sin penalización por no inscribirse, sin avisos de apertura/cupos, no puede inscribirse solo. No toca inscripciones ya hechas.

**A-10. Cambiar posiciones de un jugador.** Sin pantalla. POST `actualizar_posicion`, R:1219-1234. 1 o 2 posiciones válidas. Escribe `posicion, posiciones`. Registra `actualizar_posicion`.

**A-11. (Superadmin) Enviar enlace para cambiar contraseña.** POST `enviar_recuperacion`, R:1130-1159. No a privilegiados; 3 por hora por jugador; correo de Auth; `sendRecuperacionEmail`. No devuelve el enlace.

**A-12. (Superadmin) Eliminar jugador.** POST `eliminar_jugador`, R:534-568. No privilegiados; borra inscripciones desde hoy (UTC), cancela invitados, promueve espera, borra perfil y quizá la cuenta. La UI exige escribir el usuario; el servidor no.

**A-13. Ver solicitudes pendientes por API.** GET `pendientes`, R:132-141. Ninguna pantalla lo usa.

### Partidos e inscritos

**A-14. Ver próximos partidos e inscritos.** El navegador lee `partidos`, `inscripciones`, `invitados` con RLS (`admin/page.tsx:68-74`, `TabPartidos.tsx:165-183`).

**A-15. Crear partido.** "+ Nuevo". POST `crear_partido`, R:950-1037. Fecha válida, cupos 2-40, días antes 0-14 (400); tipo minitorneo exige `usar_minitorneo`. Inserta en `partidos` (con horas de aviso opcionales). `UNIQUE (club_id, fecha)`: un segundo partido el mismo día falla (S-03). No rechaza fechas pasadas. Registra `crear_partido`. Valores por defecto de `app_settings`.

**A-16. Repetir cada semana.** Casilla del modal. Misma acción, R:988-1026. Guarda plantilla en `app_settings.partidos_recurrentes` (una por día, máximo 8). El cron mantiene 2 por delante (`cron/notificaciones/route.ts:150-222`, `src/lib/recurrencia.ts`).

**A-17. Dejar de repetir.** POST `detener_recurrencia`, R:1040-1067. Día 0-6; 400 si no había. No borra partidos. Registra `detener_recurrencia`.

**A-18. Editar partido.** POST `editar_partido`, R:1087-1111. Mismas validaciones de fecha, cupos, días. Actualiza fecha, día, horas, cupos, días, lugar. No reacomoda inscritos al cambiar cupos, no reinicia avisos, no valida duplicado (error genérico), no avisa. Registra `editar_partido`.

**A-19. Cambiar la hora de los avisos de un partido.** "Avisos". POST `actualizar_notif`, R:1070-1084. Escribe `notif_apertura_at`, `notif_recordatorio_at` y pone AMBOS `*_sent=false` (S-05). No valida formato; devuelve `error.message`. Registra `actualizar_notif_partido`.

**A-20. Eliminar partido.** POST `eliminar_partido`, R:1114-1122. Del club. Borra en cascada inscripciones, invitados, equipos, votos, `rating_events`; insignias y movimientos de aporte quedan sin partido. No revierte puntaje ni avisa (S-07). Registra `eliminar_partido`.

**A-21. Forzar aviso de apertura.** Botón sin confirmación. POST `forzar_notif_apertura`, R:1300-1342. Partido del club. Push y correo a aprobados no suspendidos excepto rol `admin`; marca `notif_apertura_sent`. Ignora canales de Configuración y ausencias. Registra `forzar_notif_apertura`.

**A-22. Agregar un jugador a un partido.** "+ Agregar jugador" y Partidos jugados. POST `agregar_jugador_partido`, R:819-872. Partido del club (404), no inscrito (409), aprobado (400), cupo si es confirmado (400; no cuenta invitados, S-04). No mira ventana, suspensión, ausencia ni uniforme. Inserta con `added_by`. No avisa ni toca equipos. Registra `agregar_jugador_partido`.

**A-23. Remover un jugador de un partido.** POST `remover_partido`, R:635-673. Inscripción del club (404). La borra, cancela sus invitados, promueve espera, llama `/api/notify` y `sincronizarAlineacion` (`src/lib/alineacion.ts`). Registra `remover_partido`. El promovido automático no recibe aviso (S-06).

**A-24. Pasar un confirmado a espera.** POST `mover_espera`, R:676-707. Solo confirmados (400). Va al final; sincroniza equipos; no promueve a nadie. Registra `mover_espera`.

**A-25. Promover a alguien de la espera.** POST `promover_espera_manual`, R:710-816. Inscripción del club en espera. Si está lleno exige `swap_player_id` confirmado. Inserta `notificaciones_pendientes` tipo `promovido` y llama `/api/notify` (correo y push, sin mirar canales); renumera la espera y sincroniza equipos. Registra `promover_espera_manual`.

**A-26. Confirmar un invitado.** PATCH `/api/invitados`, Inv:159-224. `usar_invitados`; del club (404); no confirmado (409); cupo contando invitados (400). Avisa al anfitrión e invitado (`src/lib/invitados.ts:23`). Registra `confirmar_invitado`. El cron también promueve invitados desde `hora_promo_invitados` el día del partido.

**A-27. Remover un invitado.** DELETE `/api/invitados`, Inv:125-156. Del club. Borra; no promueve espera, no sincroniza equipos, no avisa. Registra `baja_invitado`.

**A-28. Copiar la lista al portapapeles.** Solo cliente (`TabPartidos.tsx:268`).

### Equipos

**A-29. Ver confirmados por repartir.** POST `/api/equipos` `jugadores`, Eq:88-98; `src/lib/equipos.ts:7-27`. Invitados con puntaje 3.0.

**A-30. Ver equipos guardados.** GET `/api/equipos`, Eq:15-72 (cualquier miembro del club).

**A-31. Guardar equipos (formación, orden, portero fijo).** POST `guardar`, Eq:100-126; `lib/equipos.ts:33-101`. Formación válida; partido del club; jugadores del club o invitados del partido; sin repetidos. No exige que estén confirmados ni mira el estado del partido. Borra y recrea `equipos`, `equipo_jugadores`, `invitados.equipo_id` (sin transacción; no revisa errores de esas inserciones). Registra `guardar_equipos`. Armar, sortear, cambiar colores y dos toques son solo cliente hasta guardar.

**A-32. Confirmar y avisar.** POST `confirmar`, Eq:129-212. Partido del club y 2 equipos (3 en minitorneo). Marca `confirmado` y `equipos_confirmados`; push a quien tenga suscripción y correo al resto. No mira los canales `equipos_*` (S-09), no avisa a invitados, no exige reparto completo (solo la UI). Registra `confirmar_equipos`. Desde aquí la prioridad por uniforme no saca a nadie.

**A-33. Borrar equipos.** POST `resetear`, Eq:215-221. Borra equipos y `equipos_confirmados=false`. Sin verificación de estado ni aviso. Registra `resetear_equipos`.

**A-34. Corregir el equipo de alguien.** Partidos jugados, "Equipo". POST `cambiar_equipo_jugador`, R:877-916. Partido del club, equipo de ese partido, jugador inscrito (400). Reescribe `equipo_jugadores`, revierte y reaplica puntaje (si `usar_rating`). No actualiza `equipos.alineacion` ni sirve para invitados. Registra `cambiar_equipo_jugador`.

### Cierre, marcador, foto

**A-35. Ver el partido pendiente de cierre.** GET `cierre_pendiente`, R:173-193. Terminado (hora+1 h), de los últimos 3 días, sin respuesta o jugado sin marcador.

**A-36. Responder "sí se jugó" (con o sin marcador).** Tarjeta y Partidos jugados. POST `cerrar_partido` `jugado:true`, R:1242-1287. Partido del club. Escribe `jugado, cierre_procesado`; abre votaciones solo la primera vez y avisa (`src/lib/partidoCierre.ts:34-101`, canal `evaluaciones`, módulo `usar_votacion`); guarda marcador si viene. No comprueba que el partido ya haya ocurrido. Registra `partido_jugado`.

**A-37. Responder "no se jugó".** Solo desde la tarjeta. Misma acción `jugado:false`, R:1253-1260. `jugado=false`, cierra votaciones, revierte puntaje. No borra insignias. Registra `partido_no_jugado`.

**A-38. Registrar o corregir marcador.** Equipos y Partidos jugados. POST `registrar_resultado`, R:1290-1297; `partidoCierre.ts:128-167`. Enteros 0-999 (400), partido del club. Escribe `resultado`, goles o puntos; revierte y aplica puntaje (no aplica con votación abierta). No mira `jugado`. Registra `registrar_resultado`.

**A-39. Subir o reencuadrar la foto.** POST multipart `/api/admin/foto` (`foto/route.ts:23-91`). Imagen de hasta 3 MB, tipo permitido (si viene), partido del club. Sube a `match-photos`, escribe `foto_url`, borra las anteriores. Recorte en el navegador. Registra `guardar_foto_partido`.

**A-40. Fijar la URL de la foto por API.** POST `guardar_foto_partido`, R:1631-1641. Cualquier URL válida de hasta 2048. Sin pantalla.

### Votación y puntaje

**A-41. Ver cuántos votaron.** GET `progreso_votaciones`, R:291-334. Últimos 120 días, paginado, solo conteos.

**A-42. Abrir votación a mano.** Equipos y Partidos jugados. POST `abrir_evaluaciones`, R:1345-1356. `usar_votacion`; partido del club (404). Cada llamada vuelve a avisar a los confirmados. No mira `jugado` ni fecha, no revierte puntaje (S-08). Registra `abrir_evaluaciones`.

**A-43. Cerrar votación y repartir insignias.** PUT `/api/evaluaciones`, Ev:440-480. `usar_votacion`, del club. Cierra, `tallyAndAssign` (Ev:40-124), aplica puntaje. Registra `cerrar_votacion`. El cron también cierra (00:00 del día siguiente o cuando votan todos).

**A-44. Reabrir votación.** PATCH `/api/evaluaciones`, Ev:483-520. Borra insignias y vetos del partido, revierte puntaje. No avisa. Registra `reabrir_votacion`.

**A-45. Quitar una insignia.** "×". POST `quitar_badge`, R:1405-1469. `usar_votacion`; ids válidos, motivo <= 200, partido del club, insignia existente. Veto en `badges_revocados`, borra `player_badges`, recalcula el partido, avisa al dueño (canal `badge_removido`). Registra `quitar_badge`.

**A-46. Restaurar una insignia vetada.** POST `restaurar_badge`, R:1474-1514. `usar_votacion`. Quita el veto; si la votación está cerrada recuenta y recalcula. Sin pantalla. Registra `restaurar_badge`.

**A-47. Recalcular el puntaje de un partido.** "Recalcular puntaje" (si `jugado`). POST `recalcular_partido`, R:922-947. `usar_rating`, del club. Revierte y aplica (`src/lib/rating.ts:97, 342`); explica por qué no calculó. Registra `recalcular_partido`.

**A-48. (Superadmin) Recalcular todo.** POST `recalcular_ratings`, R:1364-1400; `src/lib/recalcularRatings.ts`. Por lotes. `usar_rating`. Registra por lote.

### Fondo (todo exige `usar_fondo`)

**A-49. Ver saldo, movimientos, partidos y ranking.** GET `fondo`, R:347-451; `src/lib/fondo.ts`. Cuenta partidos no cancelados; reparte entre confirmados e invitados.

**A-50. Registrar el renglón de un partido.** POST `fondo_partido`, R:1519-1565. Tipo aporte/sin_recoger/pendiente; monto 1 a 50.000.000 si aporte; concepto de una línea <= 120; encargado del club; partido del club. Un renglón por partido (actualiza o inserta). Registra `fondo_partido`.

**A-51. Registrar un gasto.** POST `fondo_gasto`, R:1568-1593. Fecha, monto positivo (se guarda negativo), concepto obligatorio. Registra `fondo_gasto`.

**A-52. Registrar un ajuste.** POST `fondo_ajuste`, R:1598-1616. Entero firmado distinto de 0, concepto obligatorio. Registra `fondo_ajuste`.

**A-53. Borrar un movimiento.** POST `fondo_borrar`, R:1619-1628. Uuid, filtrado por club (ok aunque no exista). Borrado definitivo. Registra `fondo_borrar` (solo el id).

### Avisos

**A-54. Mandar un push manual.** POST `/api/push/test` (`push/test/route.ts`). Grupos admins/confirmados/espera/todos_partido (exigen partido del club), individual o todos; solo suscripciones del club; título 256, cuerpo 512. Sin correo. No excluye suspendidos ni pendientes. 404 si no hay suscripciones. Borra suscripciones muertas. Registra `push_manual`.

**A-55. Recibir alertas de admin.** `src/lib/notifyAdmins.ts`: registro, inscripción, baja, cierre, avisos activados; push prendido y correo apagado por defecto; van a todos los admin y superadmin del club.

**A-56. Elegir canal correo/push por evento.** Configuración, Avisos. POST `guardar_setting` con `NOTIF_CHANNEL_KEYS`. Escribe `app_settings`. Se respeta en: alertas de admin, apertura, recordatorio, votación, recordatorio de voto, insignia retirada, cupos (parcial). No en equipos, promovido, invitado (S-09).

**A-57. Probar correo y notificación.** POST `enviar_email_prueba` (R:1762-1769, a cualquier correo) y `enviar_notif_prueba` (R:1772-1792, al propio admin). Registran ambos.

**A-58. (Superadmin) Disparar el cron del club.** POST `disparar_cron`, R:1795-1806. Requiere `CRON_SECRET`; llama `/api/cron/notificaciones?club=`.

### Configuración y actividad

**A-59. Leer los ajustes.** GET `settings`, R:456-477.

**A-60. Guardar un ajuste de club.** POST `guardar_setting`, R:1645-1704. Lista blanca de claves; texto <= 500. Para admin: `usuarios_pueden_cambiar_username`, `hora_promo_invitados`, `ubicaciones`, canales, `reco_*` (quórum, pulgares, castigo y fecha), faltas, `fondo_aporte_partido`. No valida formato ni rango por clave. Upsert en `app_settings`. Registra `guardar_setting`.

**A-61. Editar insignias.** POST `guardar_badges`, R:1707-1719. `sanitizeBadges` (ids y nombres únicos, máx. 30). No exige `usar_votacion` en el servidor. Registra `guardar_badges`.

**A-62. Editar rangos de puntaje.** POST `guardar_tiers`, R:1725-1737. `sanitizeTiers` (máx. 12, mínimos 1-5). No exige `usar_rating`. Registra `guardar_tiers`.

**A-63. (Superadmin) Módulos, nombre, ciudad, configuración de juego y colores.** `guardar_setting` (R:1662-1695) y `guardar_tema` (R:1745-1757).

**A-64. (Superadmin) Recomprimir avatares.** GET `avatares` y POST `/api/admin/avatar`. WebP/PNG <= 512 KB, firma verificada, jugador del club.

**A-65. Ver la actividad.** GET `logs`, R:120-130. Club, 10 días, 500 filas, incluye IP. Filtros solo en cliente.

### Módulos y ajustes, resumen

| Módulo | Apagado, en el panel | Servidor |
|---|---|---|
| `usar_invitados` | se ocultan espera de invitados y ajustes | bloquea alta y confirmación; no el borrado |
| `usar_uniforme` | se ocultan filtro y control | sin prioridad; `toggle_uniform` sigue aceptando |
| `usar_fondo` | se oculta Fondo | 403 en GET y 4 POST |
| `usar_votacion` | se ocultan votación e insignias | 403 en abrir/quitar/restaurar/cerrar/reabrir; el cierre de partido no abre |
| `usar_pulgares` | se oculta su tarjeta | solo afecta la votación |
| `usar_rating` | se oculta puntaje | 403 en recalcular; no aplica ni revierte |
| `usar_minitorneo` | se oculta el selector de tipo | 403 al crear; el cron crea "normal" |

## 4. Ciclo de un partido desde el admin

1. **Crear** (A-15) o dejar que la serie lo cree (A-16). Uno por fecha y club.
2. **Abrir inscripciones:** no hay botón. La ventana se calcula: desde `fecha - dias_antes` a `hora_apertura` hasta la hora del partido, hora Colombia (`src/lib/partidos.ts:34-59`). La columna `inscripcion_abierta` se inserta en `false` y el panel no la usa. El aviso de apertura sale 5 min antes y el recordatorio 9 h antes (`src/lib/notifHorario.ts`); se ajustan (A-19) o se fuerza (A-21).
3. **Inscritos, espera, invitados:** con uniforme prendido, sin uniforme se entra a espera; con uniforme y cupo lleno se saca al último confirmado sin uniforme, salvo equipos confirmados. El admin agrega, remueve, mueve y promueve (A-22 a A-25); confirma invitados (A-26). Las bajas promueven al primero en espera.
4. **Equipos y formación** (A-29 a A-32): repartir, formación, portero fijo, sortear, guardar, confirmar (avisa). Las bajas posteriores ajustan la alineación solas, salvo los casos de S-10.
5. **Cierre:** una hora después del partido, si hay confirmados >= cupos-1 el cron lo marca jugado y abre votación; si no, pregunta a los admins (A-35 a A-37). La tarjeta solo mira 3 días.
6. **Marcador y foto** (A-38, A-39).
7. **Votación:** se abre al marcar jugado; se cierra sola o a mano (A-42, A-43).
8. **Puntaje:** se aplica con marcador guardado y votación cerrada; nunca en partidos no jugados.
9. **Correcciones:** marcador, equipo, agregar/remover + recalcular (A-34, A-47), insignias (A-45), reabrir votación (A-44), borrar partido (A-20).

## 5. Límites y extensiones

- Posiciones de otro jugador (`actualizar_posicion`), restaurar insignia y ver pendientes existen en la API sin pantalla.
- Partidos pasados sin respuesta de más de 3 días: solo se pueden marcar como jugados desde Partidos jugados; no hay "no se jugó" allí.
- Panel: 8 próximos partidos; historial: 30; actividad: 10 días y 500 filas; push manual solo push.
- Un partido por día y por club (restricción de base).
- Configurable por club: módulos, cupos por defecto, invitados por jugador, horas, quórum, pulgares, faltas, castigo por no votar, insignias, rangos, colores, canales, aporte, canchas.
- Fijo en código: ventanas de aviso (5 min, 9 h), 2 semanas por delante, 8 series, 90 días de ausencia, 5 a 11 titulares, colores de equipo.
- No hay: gestión de roles, edición del nombre o correo de un jugador, exportar datos, deshacer borrados.

## 6. Lo que sigue abierto

- `toggleSetting` no avisa si el guardado falla, y cada salida de un campo guarda aunque no cambie.
- Partidos pasados sin respuesta de más de 3 días no tienen "no se jugó" en Partidos jugados.
- Los filtros de Actividad no cubren ausencia, fondo ni cierre, y conservan "Carta".
- Sin pantalla: `pendientes`, `actualizar_posicion`, `restaurar_badge`.
