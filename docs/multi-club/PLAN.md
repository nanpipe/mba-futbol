# Multi-club: auditoría y plan

Fecha: 2026-12-23. Revisado sobre `main` en `9dd5a50`, leyendo código y migraciones. Producción no se consultó.
Estado: **aprobado (2026-12-24)**. Hecho: bloqueos por IP, cierre según cupos, esquema de staging. Fases 1 a 4 programadas y probadas en local (2026-12-26), sin publicar.

## Decisiones ya tomadas
- Varios clubes independientes. Demo con 2 o 3 clubes, sin cobrar.
- Vercel se queda. Hostinger solo dominio y DNS.
- **Una sola dirección para todos, `futbolmba.com`. Sin subdominios por club** (§0).
- Una persona puede estar en dos clubes.

## 0. Una sola dirección

Crear un club es crear una fila en `clubs`: no se toca Vercel ni Hostinger.

- **Entrada:** `futbolmba.com/<slug>` (ej. `/mba`) guarda el club en una cookie y lleva al login o registro con su nombre y colores. Las demás pantallas no llevan el slug.
- **Slugs reservados:** no pueden coincidir con pantallas existentes (`admin`, `perfil`, `login`, `api`…). Se valida al crear el club.
- **Club activo:** la cookie dice cuál se quiere ver; **el servidor comprueba en cada petición que la persona tiene perfil aprobado ahí**. La cookie nunca da permiso.
- **Sin cookie:** un solo club → entra directo; dos o más → selector.
- **Login por usuario:** se busca en el club de la cookie. Sin club, solo si el usuario es único; si se repite, se pide el correo.
- **Notificaciones y enlaces a un partido** llevan su club, para que abran en el correcto aunque el activo sea otro.
- **Se acepta:** ícono y nombre de la app instalada iguales para todos.
- `staging.futbolmba.com` se queda. `mba.futbolmba.com` funciona pero no se comparte; al final redirige a `futbolmba.com`.
- El middleware deja de leer el club del subdominio.

## 1. Una persona en dos clubes

Hoy `profiles.id` ES el usuario de login, y ahí mismo viven club, rol, rating, ban, uniforme y ausencia. Por eso una cuenta solo cabe en un club.

**Propuesta: un perfil por club.** Se agrega `profiles.user_id` (la persona que inicia sesión) y `profiles.id` pasa a ser "esta persona en este club".

- En los perfiles actuales `user_id = id`: no cambia ningún dato ni se pierde historia.
- Inscripciones, votos, pulgares, rating, reconocimientos y fondo ya apuntan a `profiles.id`: quedan separados por club sin tocarlos.
- Rating, rol, ban, uniforme, ausencia y apodo son propios de cada club. Correo y contraseña son de la persona.
- Alternativa descartada: tabla `membresias` aparte. Obliga a reescribir las consultas a `profiles` (36 archivos) y unos 40 cruces que leen el nombre desde ahí.

Qué hay que cambiar:
1. Un helper único `miembroActual(req)`: usuario + club activo → perfil. Hoy unas 20 rutas buscan el perfil con `user.id` y toman el club de ahí, **sin mirar cuál club está activo**.
2. Las lecturas directas del navegador (`page.tsx`, `perfil`, `historial`, `admin`, `TabHistorial`, `TabPartidos`) no filtran por club: dependen de que RLS solo deje ver uno. Con dos clubes se mezclarían partidos y jugadores.
3. `mi_club_id()` y las políticas RLS que dan por hecho un solo club.
4. Quien ya tiene cuenta y entra a otro club ve "Pedir unirme", no un registro nuevo.

### Riesgos que aparecen con dos clubes
| Qué | Dónde | Arreglo |
|---|---|---|
| El superadmin de un club puede cambiar la contraseña de un jugador y entrar como él **a su otro club** | `api/admin`, `cambiar_password` | Quitarlo; que envíe el correo de recuperación |
| Eliminar a un jugador borra su cuenta completa, también la del otro club | `api/admin`, `eliminar_jugador` y rechazo de solicitudes | Borrar solo el perfil de ese club |
| Login y "usuario disponible" buscan sin club; dos usuarios iguales rompen el ingreso de ambos | `api/auth/resolver` | Buscar dentro del club |
| Cualquier jugador puede leer correo e IP de registro de todo su club, según las políticas del repo | política `Ver perfiles del club` | Limitar las columnas visibles |
| Una cuenta por IP y un ingreso por IP cada hora, **entre todos los clubes**: dos personas en el mismo wifi se bloquean | `check-registro`, `log-login` | **Hecho (2026-12-23):** se quitaron los dos bloqueos para todos |
| Varios avisos buscan los celulares por jugador, sin filtrar club | 10+ sitios | Se resuelve con el perfil por club; verificarlo |

## 2. Lo que está fijo en el código

### Bugs para otro club (y uno para ustedes)
- **Nombre del club y Ciudad no hacen nada.** El panel los guarda en `app_settings`; la app lee la tabla `clubs`.
- **"Se jugó" automático exigía más de 12 confirmados.** Hecho (2026-12-23): ahora depende de los cupos del partido, lleno o a uno de llenarse.
- **La descripción del recordatorio de votación dice 7 PM del día siguiente**; sale a las 10 PM del mismo día.
- **La cancha por defecto es "Maracaná, Cali"** para cualquier club.
- **"Aizaga del Partido"** y sus compañeros les llegarían a todos los clubes nuevos como reconocimientos iniciales.

### Fijo → dato del club
| Qué | Hoy |
|---|---|
| Nombre | "MBA" escrito en correos, avisos, manifest, Fondo y Wrapped |
| Logo dentro de la app | `clubs.logo_url` existe y nadie lo usa. El ícono instalado queda común (§0) |
| Enlaces de los correos | `mba-futbol.vercel.app` escrito a mano; pasan a `futbolmba.com` con la mudanza |
| Colores de los equipos | Blanco, negro, morado; hasta en columnas (`puntos_blanco`…) |
| Zona horaria | Colombia, en todo |
| Nequi del desarrollador | Broma del ingreso bloqueado en el login, y la chela del Wrapped |

## 3. Qué va en el panel

### Módulos (prender o apagar por club)
Un solo bloque arriba en Ajustes. Apagado = desaparece del menú y el servidor lo rechaza.

| Módulo | Hoy | Club nuevo |
|---|---|---|
| Invitados | ya se puede | prendido |
| Uniformes | ya se puede | apagado |
| Fondo | siempre | apagado |
| Votación y reconocimientos | siempre | prendido |
| Pulgares | siempre | prendido |
| Rating visible y castigos | siempre | prendido, sin castigos |
| Minitorneo (3 equipos) | siempre | apagado |
| Votos de alineación | siempre | apagado |
| Balanceador con IA | siempre | apagado (usa el reparto simple) |
| Wrapped | ya se puede | apagado |

**MBA conserva exactamente lo que tiene hoy.**

### Valores que faltan en el panel
- Nombre y color de cada equipo.
- Hora del recordatorio de votación (22:00) y horas antes del recordatorio de partido (9).
- Aporte por partido del fondo: el ajuste existe, pero no tiene campo.
- Logo.

### Listas para añadir y quitar
Ya existen: reconocimientos, rangos, partidos recurrentes, canchas (hoy es un cuadro de texto; pasarlo a lista). Nueva: colores de equipos.

### Se queda en el código, a propósito
Paso y topes del rating (0.02, ±0.075, ±0.15) y escala 1–5: cambiarlos reescribe la historia. Posiciones, límites de fotos, español y zona horaria Colombia mientras todos los clubes sean de acá.

## 4. Roles
Hoy `superadmin` es el dueño de su club. Falta un nivel por encima, **operador de la plataforma**, para crear clubes. No debe dar acceso automático a los datos de cada club.

## 5. Orden de trabajo
Cada fase se publica sola y MBA no nota el cambio.

0. **Staging.** Base propia y variables de Preview. Ver `docs/staging.md`.
1. **Configuración.** Bugs de §2, módulos y valores de §3, nombre y logo por club. Sin migración, salvo los colores de equipos si se cambian las columnas (se puede evitar: guardar solo nombre y color visibles).
2. **Perfil por club.** Migración, `miembroActual`, RLS y los riesgos de §1. Es la fase delicada.
3. **Entrada y selector** (§0): `/<slug>`, cookie de club activo, "Pedir unirme".
4. **Alta de clubes y prueba de aislamiento.** Panel de operador, un club canario y un script que intente leer y escribir lo del otro por cada ruta, también falsificando la cookie.
5. **Entran los 2 o 3 clubes de prueba.**
6. **Mudanza de MBA** a `futbolmba.com`, una sola vez y de un golpe (decidido 2026-12-26): la dirección vieja solo muestra "Nos mudamos" y todos reinstalan. Se hace antes del 7 de enero, sin partidos de por medio.

Ningún club real entra antes de pasar la fase 4.
