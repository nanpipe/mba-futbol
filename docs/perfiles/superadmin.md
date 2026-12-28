# Perfil Superadmin (y Operador de la plataforma)

> Barrido del 2026-12-27 sobre `dd55101`. Los números de línea son de ese commit. Las fallas que encontró se corrigieron después; al final está lo que sigue abierto.

Barrido del código en la rama `staging`. Todo sale de leer el código; no se ejecutó nada ni se miró ninguna base de datos. Las rutas son relativas a `src/`.

## 1. Resumen

| | Admin | Superadmin | Operador de la plataforma |
|---|---|---|---|
| Qué es | `profiles.role = 'admin'` en un club | `profiles.role = 'superadmin'` en un club (el dueño del club) | Una fila en la tabla `plataforma_operadores` (por cuenta de Auth, no por club) |
| Alcance | Su club | Su club | Lista de clubes; no ve datos de jugadores |
| Pantalla | `/admin` | `/admin` con extras | `/plataforma` |
| Cómo se obtiene | Solo por SQL (no hay ruta en la app) | Lo nombra el operador, si el club no tiene ninguno | Solo por SQL |

- El superadmin hereda todo lo del admin (`lib/miembro.ts:56`: `rol: 'admin'` acepta superadmin).
- **Puede además:** prender y apagar módulos, cambiar nombre y ciudad, colores, configuración de juego, recalcular todos los puntajes, recomprimir avatares, eliminar jugadores, mandar el enlace de cambio de contraseña y disparar el cron.
- **No puede:** nombrar ni quitar admins, transferir su rol, ni suspender o eliminar a otro admin o superadmin (`api/admin/route.ts:53-55`). Ninguna ruta de `/api/admin` escribe `profiles.role`; la única que escribe `role` para subirlo es `api/plataforma`. Tampoco fija contraseñas, ni crea o borra clubes.
- **El operador no es un superadmin.** Ser operador no da acceso a `/admin` de ningún club. Una misma persona puede ser las dos cosas. `/clubes` es otra pantalla: "Tus clubes", para que cualquier usuario cambie de club o pida unirse.

## 2. Pantallas y controles que solo ve el superadmin

Todo está en `/admin`. La bandera es `isSuperAdmin` (`app/admin/page.tsx:95`).

| Dónde | Control | Referencia |
|---|---|---|
| Club → Configuración → Club | Tarjeta "Módulos" | `components/admin/tabs/TabAjustes.tsx:423` |
| Ídem | Nombre y Ciudad editables (el admin los ve deshabilitados) | `TabAjustes.tsx:464` |
| Ídem | "Colores del club" | `TabAjustes.tsx:539`, `components/admin/ColoresClub.tsx` |
| Configuración → Puntaje | "Recalcular ratings" (con módulo Puntaje prendido) | `TabAjustes.tsx:650` |
| Ídem | "Recomprimir avatares" | `TabAjustes.tsx:688` |
| Ídem | "Configuración de juego" | `TabAjustes.tsx:789` |
| Configuración → Revisar | "Disparar cron manualmente" | `TabAjustes.tsx:878` |
| Jugadores → Editar | "Enviar enlace para cambiar contraseña" | `components/admin/tabs/TabJugadores.tsx:402` |
| Jugadores → Editar → Zona de riesgo | "Eliminar jugador permanentemente" | `TabJugadores.tsx:442` |

El operador ve un enlace "Plataforma" en Mi perfil (`app/perfil/page.tsx:605`).

## 3. Capacidades

Salvo que se diga otra cosa, las rutas son `POST /api/admin` (`api/admin/route.ts`), que exige mínimo admin (`:482`) y filtra por el club del perfil. "Servidor: sí" significa que el servidor rechaza con 403 a un admin normal. El registro de actividad es `activity_log`.

### S-01 Prender y apagar módulos
- **Qué hace:** activa o desactiva cada función del club.
- **Dónde:** tarjeta Módulos. `accion: guardar_setting`, `route.ts:1645-1704`.
- **Reglas:** la clave debe estar en `ALLOWED_KEYS`; el valor debe ser `true`, `false`, `'true'` o `'false'`. **Servidor: sí** (`:1661-1666`).
- **Escribe:** `app_settings` (`club_id`, `key`, `value` booleano, `updated_by`).
- **Registro:** `guardar_setting`. Sin avisos.
- **Efecto:** ver sección 4. La pantalla llama `refrescarClub()` (`TabAjustes.tsx:199-213`); otros dispositivos tardan hasta 5 minutos (`hooks/useClub.ts:52`).

### S-02 Cambiar nombre y ciudad del club
- **Qué hace:** edita `clubs.nombre` / `clubs.ciudad`.
- **Dónde:** Configuración del club, se guarda al salir del campo. `guardar_setting` con `club_nombre` / `club_ciudad`, `route.ts:1667-1681`.
- **Reglas:** nombre de 1 a 40 caracteres en una línea; ciudad vacía o hasta 60. **Servidor: sí.**
- **Escribe:** `clubs`. **Registro:** `guardar_setting`.
- **Efecto:** nombre en la app y en correos; puede tardar 5 minutos (caché en `middleware.ts`).

### S-03 Colores del club
- **Qué hace:** elige color principal, acento y fondo.
- **Dónde:** "Colores del club". `accion: guardar_tema`, `route.ts:1745-1759`.
- **Reglas:** `parseTema` acepta solo `#rrggbb` y un fondo de la lista. Los chequeos de contraste avisan, no bloquean (`lib/tema.ts:192`). **Servidor: sí** (`SUPERADMIN_ONLY`, `route.ts:45`).
- **Escribe:** `app_settings` clave del tema. **Registro:** `guardar_tema`.
- **Efecto:** `<style>` en el `<head>` y manifest; caché de 60 s por instancia (`lib/temaServidor.ts`).

### S-04 Configuración de juego
- **Qué hace:** valores por defecto de cupos, horas, días de apertura e invitados por jugador.
- **Dónde:** "Configuración de juego". `guardar_setting`, `route.ts:1683-1704`.
- **Reglas:** **Servidor: sí** para el rol (`:1684`). No valida tipo ni rango (los `min`/`max` de `lib/gameConfig.ts` no se aplican); solo un largo máximo de 500.
- **Escribe:** `app_settings` como texto. **Registro:** `guardar_setting`.
- **Efecto:** ver sección 4. La pantalla no muestra error si falla el guardado (`TabAjustes.tsx:224-237`).

### S-05 Recalcular todos los puntajes
- **Qué hace:** borra el historial de puntaje del club y lo reconstruye partido por partido.
- **Dónde:** "Recalcular ratings". `accion: recalcular_ratings`, `route.ts:1364-1402`; `lib/recalcularRatings.ts`.
- **Reglas:** confirmación en pantalla; `desde_fecha` debe ser fecha; exige módulo Puntaje (`route.ts:48-52`). **Servidor: sí.** Va en lotes de 12.
- **Escribe:** borra `rating_events` del club (`recalcularRatings.ts:88`), pone `profiles.habilidad = 3.0` a todos (`:92`), reescribe los eventos, y sube a 3.0 a quien quede por debajo al llegar al primer partido de 2027 (`:116-132`).
- **Registro:** `recalcular_ratings` por cada lote. Sin avisos.
- **Efecto:** cambian los puntajes de todo el club. Baneados y no aprobados quedan en 3.0.

### S-06 Recomprimir avatares
- **Qué hace:** convierte las fotos de perfil grandes a versiones livianas, desde el navegador del superadmin.
- **Dónde:** "Recomprimir avatares". Lista: `GET /api/admin?accion=avatares` (`route.ts:280-289`). Subida: `POST /api/admin/avatar` (`api/admin/avatar/route.ts:47-98`).
- **Reglas:** máximo 512 KB, solo WebP/PNG con firma verificada, jugador del club. **Servidor: sí** en ambas (`route.ts:281`, `avatar/route.ts:48`).
- **Escribe:** storage `avatars/<profile_id>/avatar.png` (sobrescribe, sin vuelta atrás) y `profiles.avatar_url`.
- **Registro:** `recomprimir_avatar`.

### S-07 Eliminar un jugador permanentemente
- **Qué hace:** borra el perfil del club y, si no le queda otro perfil ni es operador, también la cuenta.
- **Dónde:** Zona de riesgo. `accion: eliminar_jugador`, `route.ts:534-568`; `borrarPerfil` `:68-81`.
- **Reglas:** escribir el usuario para confirmar (solo en pantalla); no aplica a admin ni superadmin. **Servidor: sí** para el rol (pero ver D-01).
- **Escribe:** borra inscripciones desde hoy e invitados, promueve la espera, borra `profiles` (cascada: inscripciones históricas, votos, puntajes, etc.) y quizá `auth.users`.
- **Registro:** `eliminar_jugador` con usuario y correo. No llama `/api/notify` ni `sincronizarAlineacion`.

### S-08 Enviar enlace para cambiar contraseña
- **Qué hace:** manda al correo de la cuenta un enlace de recuperación.
- **Dónde:** modal Editar. `accion: enviar_recuperacion`, `route.ts:1130-1159`.
- **Reglas:** jugador del club, no privilegiado, máximo 3 por hora por jugador. Usa el correo de Auth; el enlace no se devuelve ni se registra. **Servidor: sí.**
- **Escribe:** nada propio. **Correo:** sí. **Registro:** `enviar_recuperacion`.

### S-09 Disparar el cron manualmente
- **Qué hace:** corre las notificaciones y tareas pendientes del cron solo para su club.
- **Dónde:** Revisar. `accion: disparar_cron`, `route.ts:1795-1806`; llama `/api/cron/notificaciones?club=<id>`.
- **Reglas:** requiere `CRON_SECRET`. **Servidor: sí.**
- **Escribe / envía:** lo mismo que el cron (avisos push y correos reales, partidos recurrentes, cierres, promociones).
- **Registro:** `disparar_cron_manual`.

### S-10 Heredadas del admin
Todo lo demás del panel (partidos, equipos, jugadores, fondo, historial, avisos, ajustes no exclusivos) lo comparte con el admin; ver el documento de Admin.

### S-11 Recibir avisos de administración
Recibe los mismos avisos que un admin (`lib/notifyAdmins.ts:28`, grupo `admins` de `/api/push/test`).

### O-01 Entrar a la plataforma
- **Qué hace:** ver `/plataforma`.
- **Dónde:** `app/plataforma/page.tsx`; `api/plataforma/route.ts:21-33`.
- **Reglas:** sesión y fila en `plataforma_operadores`; 60 peticiones por minuto. **Servidor: sí**, en GET y POST.

### O-02 Listar clubes
- **Qué hace:** nombre, enlace, ciudad, número de aprobados y si tiene superadmin.
- **Dónde:** `GET /api/plataforma`, `route.ts:35-62`.
- **Reglas:** si falla la lectura de perfiles responde error, no un conteo a medias. No devuelve datos de personas. No escribe.

### O-03 Crear un club
- **Qué hace:** crea el club con sus ajustes iniciales.
- **Dónde:** formulario "Crear club". `accion: crear_club`, `route.ts:69-98`.
- **Reglas:** nombre 1-40; enlace 2-30 letras, números o guiones, no reservado (`lib/slugs.ts`); repetido → 409; ciudad hasta 60. **Servidor: sí.**
- **Escribe:** `clubs` y `app_settings` con `AJUSTES_CLUB_NUEVO` (`lib/modulos.ts`); si los ajustes fallan, intenta borrar el club.
- **Registro:** `crear_club` con `username: 'operador'`, sin identificar qué operador.
- **Efecto:** Invitados, Votación, Pulgares y Puntaje prendidos; Uniforme, Fondo y Minitorneo apagados; castigo por no votar apagado; solo reconocimientos positivos.

### O-04 Copiar o compartir el enlace del club
Botón de la tarjeta (`app/plataforma/page.tsx`, `TarjetaClub`). Solo navegador; no escribe.

### O-05 Nombrar el primer superadmin
- **Qué hace:** convierte en superadmin a alguien ya registrado en el club.
- **Dónde:** `accion: nombrar_superadmin`, `route.ts:100-137`.
- **Reglas:** el club no puede tener superadmin (409); el usuario debe existir en ese club; si dos quedan a la vez, se deshace. **Servidor: sí.**
- **Escribe:** `profiles.role = 'superadmin'`, `aprobado = true`.
- **Registro:** `nombrar_superadmin`. Sin correo ni push al nombrado.

El operador no puede editar, pausar ni borrar clubes, ni cambiar o quitar un superadmin.

## 4. Módulos y ajustes del club

Todas las claves se guardan en `app_settings` (salvo nombre y ciudad). "Sin guardar" es lo que hace el código si no hay fila. En un club nuevo solo se guardan las de `AJUSTES_CLUB_NUEVO`; las demás están "sin guardar".

### 4.1 Módulos (solo superadmin)

| Clave | La pantalla dice | Dónde se lee | Sin guardar | Club nuevo | Huecos |
|---|---|---|---|---|---|
| `usar_invitados` | Los jugadores pueden traer invitados | `api/invitados/route.ts:26,164`; `api/invitados-guardados/route.ts:17`; `api/cron/notificaciones/route.ts:728`; `app/page.tsx:553`; `app/perfil/page.tsx:523`; `TabPartidos.tsx:136`; `TabAjustes.tsx:196,494` | Prendido | Prendido | Apagado, los ya confirmados siguen ocupando cupo (a propósito). `api/invitados` solo compara con `false` booleano |
| `usar_uniforme` | **Preguntar** si tienen camiseta blanca y negra | `api/inscripciones/route.ts:106-114`; `app/admin/page.tsx:54` → `TabJugadores.tsx:214,378`; `PerfilJugadorModal.tsx:188` | Prendido | Apagado | **Ver abajo** |
| `usar_fondo` | Caja del club | `api/admin/route.ts:48-49,348`; `app/admin/page.tsx:56,206,251`; `TabAjustes.tsx:515` | Prendido | Apagado | No encontré lector que la ignore |
| `usar_votacion` | Evaluar y votar reconocimientos | `api/evaluaciones/route.ts:132,295,445,488`; `lib/partidoCierre.ts:41`; cron `:293,449`; `api/admin/route.ts:50`; `app/page.tsx:789,845`; `perfil`, `CierrePartidoCard`, `TabEquipos`, `TabHistorial`, `MatchResultCard` | Prendido | Prendido | Lo ya ganado se oculta, no se borra |
| `usar_pulgares` | Pulgar arriba o abajo | `api/evaluaciones/route.ts:279,370`; `TabAjustes.tsx:759` | Prendido | Prendido | `lib/rating.ts` no consulta la clave: un recálculo sigue contando los pulgares viejos |
| `usar_rating` | Calcular y mostrar el puntaje | `lib/rating.ts:108,350`; `api/puntaje/route.ts:29`; `api/historial/route.ts:93`; `api/admin/route.ts:51`; `api/evaluaciones/route.ts:280`; `MenuInferior.tsx:25`; `perfil`, panel, `MatchResultCard`, `notifyBadge.ts:74` | Prendido | Prendido | Apagado, `revertMatchRatings` tampoco revierte |
| `usar_minitorneo` | Partidos de tres equipos | `api/admin/route.ts:964`; cron `:171,186`; `TabPartidos.tsx:135,900` | Prendido | Apagado | La recurrencia convierte la plantilla en partido normal pero conserva sus cupos de minitorneo |

#### "Uniforme": qué hace en realidad

Lo marca un admin en la ficha de cada jugador, también a otros admins y superadmins. Con el módulo prendido:

1. Quien tiene uniforme entra directo; quien no, va a la espera aunque sobren cupos, y la pantalla se lo dice.
2. Con el partido lleno y sin equipos confirmados, quien tiene uniforme desplaza al último confirmado sin uniforme.
3. Al liberarse un cupo sube el primero de la espera, tenga o no uniforme. Un admin también puede darle cupo a mano.
4. Con el módulo apagado nada de esto aplica. En un club nuevo nace apagado.

### 4.2 Ajustes del club y de juego

| Clave | Quién (servidor) | La pantalla dice | Dónde se lee | Sin guardar | Huecos |
|---|---|---|---|---|---|
| `club_nombre`, `club_ciudad` (tabla `clubs`) | Superadmin | Nombre y ciudad | `middleware.ts`, `api/club`, correos | Los de creación | Caché de 5 min |
| `usuarios_pueden_cambiar_username` | Admin | Permite cambiar el usuario desde el perfil | `api/perfil/route.ts:34` (exige `true`) | Apagado | **Sin efecto visible:** `app/perfil/page.tsx` solo envía `posiciones` (`:209`) y `avatar_url` (`:349`); no hay campo para cambiar el usuario |
| `hora_promo_invitados` | Admin | Hora de promoción de invitados | cron `:800`; `app/page.tsx:531,779`; `api/club` | 2:00 PM | Texto inválido cae en 2 PM sin avisar |
| `ubicaciones` | Admin | Una cancha por línea | `TabPartidos.tsx:132-133` | Cancha fija solo para el club original; vacío en otros | La recurrencia usa el lugar guardado en la plantilla |
| `cupos_default` | Superadmin | Cupos partido normal | `TabPartidos.tsx:138` | 14 | Fuera de 2-40 se acepta al guardar y falla al crear partido (`route.ts:954`) |
| `cupos_minitorneo` | Superadmin | Cupos minitorneo | `TabPartidos.tsx:139` | 21 | Igual |
| `max_invitados` | Superadmin | Invitados por jugador | `api/invitados/route.ts:29`; `api/club` → `app/page.tsx:551` | 3 | **Con 0 el inicio muestra 3** (`parseInt(...) \|\| 3`); el servidor sí aplica 0 |
| `hora_partido_default` | Superadmin | Hora de partido | `TabPartidos.tsx:140` | 19:00 | Sin validar formato |
| `hora_apertura_default` | Superadmin | Hora de apertura | `TabPartidos.tsx:141` | 10:00 | Sin validar formato |
| `dias_antes_default` | Superadmin | Días antes | `TabPartidos.tsx:142` | 2 | Fuera de 0-14 falla al crear |
| `fondo_aporte_partido` | Admin | Valor prellenado del aporte | `lib/fondoConfig.ts`; `api/admin/route.ts` (`accion=fondo`) | 14000 | No cambia lo ya registrado |
| `rating_faltas_gap` | Admin | Faltas seguidas antes de restar | `lib/faltas.ts` → `lib/rating.ts`, `api/puntaje`, ficha | 3 (acotado 1-10) | |
| `reco_min_votos` / `reco_min_votantes` / `reco_min_ganador` | Admin | Quórum | `lib/reconocimientos.ts`; cron `:468` | 5 / 8 / 2 | |
| `reco_thumbs_paso` | Admin | Pulgares por escalón | `lib/reconocimientos.ts` → rating, puntaje | 3 | |
| `reco_castigo_no_votar` | Admin | Castigar a quien no vota | `lib/reconocimientos.ts`; cron `:451` | Prendido (pero sin fecha no castiga) | Club nuevo: apagado |
| `reco_castigo_no_votar_desde` | Admin | Solo partidos desde | `lib/reconocimientos.ts` | Vacío = nunca | |
| Insignias (`guardar_badges`, `route.ts:1707`) | Admin | Reconocimientos del club | `lib/categorias.ts` | Lista por defecto | Club nuevo: solo positivas |
| Rangos (`guardar_tiers`, `route.ts:1725`) | Admin | Rangos de puntaje | `lib/tier.ts`; `api/club` | Lista por defecto | |
| Tema (`guardar_tema`) | Superadmin | Colores | `lib/temaServidor.ts` | Colores de `globals.css` | |
| `partidos_recurrentes` (no pasa por `guardar_setting`) | Admin (`crear_partido`, `detener_recurrencia`) | Repetir cada semana | `lib/recurrencia.ts`; cron `:157` | Ninguno | |

### 4.3 Canales de aviso (`<evento>` correo y push)

Los guarda cualquier admin (`NOTIF_CHANNEL_KEYS`). Sin guardar: valor de `lib/notifications.ts`.

| Evento | ¿El envío respeta el interruptor? |
|---|---|
| Nuevo registro, inscripción, baja, avisos activados | Sí (`lib/notifyAdmins.ts`) |
| ¿Se jugó el partido? | Usa `notifyAdmins` según el diseño; no verifiqué el punto de envío |
| Apertura, recordatorio, recordatorio de votación | Sí en el cron (`:554`, `:640`, `:447`). "Forzar notif apertura" no lo mira (`route.ts:1300`) |
| Evaluaciones abiertas | Sí (`lib/partidoCierre.ts:62`) |
| Reconocimiento retirado | Sí (`lib/notifyBadge.ts:36`) |
| Cupos disponibles | Parcial: el cron principal mira solo el push `notif_cupos` (`:724`); el correo no existe |
| Invitado confirmado | **No**: `lib/invitados.ts` envía push y correo sin leer los ajustes |
| Promovido de espera | **No**: `api/notify/route.ts:46-70` y cron `:850-860` |
| Equipos confirmados | **No**: `api/equipos/route.ts:177-205` |

Además, "Partido mañana" se controla con `notif_dia_antes` (cron `:723`), que no está en la pantalla ni en las claves permitidas: no se puede apagar desde la app.

## 5. Límites y extensiones

- No hay gestión de roles dentro del club (nombrar admin, transferir superadmin).
- El operador solo crea y nombra una vez; no edita, suspende ni borra clubes.
- `clubs.plan`, `subscription_status`, `logo_url`, `color_primary`, `dias_juego`, `hora_default` salen en `/api/club` (`api/club/route.ts:29`) y no encontré pantalla que los use o edite; `x-club-status` se envía (`middleware.ts:194`) y nadie lo lee. Espacio para planes y logo.
- Un club nuevo no tiene paso guiado para canchas, colores ni configuración de juego.
- El guardado de textos e interruptores de Ajustes no muestra errores, salvo módulos, nombre y ciudad.
- **HANDOFF frente al código:** la cabecera todavía habla del Wrapped y `wrapped_publico`; en `staging` ya no existen (§5 del mismo archivo lo aclara). `docs/multi-club/PLAN.md` describe la contraseña fijada por el superadmin como riesgo; ya está reemplazada por el enlace (S-08).

## 6. Lo que sigue abierto

- Recalcular todos los puntajes no es una sola operación: si se corta a la mitad, hay que volver a correrlo.
- Recalcular sube a 3.0 a quien esté por debajo, en todos los clubes. Es la base de 2027, a propósito.
- Los pesos del puntaje (faltas, quórum, castigo, insignias, rangos) los puede cambiar un admin, no solo el superadmin.
- No hay gestión de roles dentro del club.
