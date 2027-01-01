# Auditoría de performance — 2027-01-01

Cómo se probó, qué se encontró y qué conviene arreglar, en orden.
Para repetirla: `node scripts/carga/correr.mjs [--usuarios=100] [--latencia=30] [--pesos] [--detalle] [--sin-build]`.

## Estado (2027-01-01, después de los arreglos)

| # | Hallazgo | Estado | Medido antes → después |
|---|---|---|---|
| 1 | Puestos de espera repetidos | Arreglado: desempate por llegada en todo lo que ordena la espera (sin migración) + `inscribir_en_espera` con candado (**migración `20270106`, pendiente**) | 35–41 repetidos de 86 → 0 con la migración; sin ella siguen, pero quién sube va por orden de llegada |
| 2 | Doble `getUser` por llamada | Arreglado: el middleware usa `getSession` (solo renueva la sesión; no decide permisos) | −1 consulta en cada llamada a la API y en cada página |
| 3 | Límite por IP en inscripciones | Arreglado: 300/h por IP contra avalanchas + 20/h por persona; middleware 200/min | misma IP: 80 de 100 rebotaban → 100 de 100 entran |
| 4 | `renumerarEspera` fila por fila | Arreglado con `renumerar_espera` (**migración `20270106`**) | bajarse con 86 en espera: 3,8 s / 112 consultas → 0,75 s / 24 |
| 5 | `app_settings` leído muchas veces | Arreglado: `lib/ajustesClub.ts` lee la fila del club una vez por petición | `/api/puntaje`: 15 → 5 consultas, 319 → 147 ms |
| 6 | Push a admins antes de responder | Arreglado: `after()` en inscribirse y bajarse. Agruparlos en la apertura queda pendiente | — |
| 7 | Región Vercel vs. Supabase | **Pendiente de verificar** (lo ve el dueño en los paneles) | — |
| 8 | El inicio encadena consultas | Mejorado: inscripciones, equipos e invitados a la vez; colores junto con el último partido; sesión sin viaje a Auth. La ruta única `/api/inicio` queda pendiente | −3 rondas de red desde el celular |

Navegación con 100 a la vez: 5.000 → 3.300 consultas a Supabase. El código funciona con y sin la migración (probado de las dos formas).

## Cómo se probó

- La app **compilada para producción** (`next build` + `next start`), no el modo desarrollo.
- Contra el Postgres de prueba de `scripts/aislamiento` (el esquema real de staging), **sin red y sin tocar producción ni staging**: nada se envía (los push a admins quedan bloqueados y se cuentan).
- Un club con 100 jugadores (70 con uniforme, 30 sin), un partido de 14 cupos con la inscripción abierta y un año de historia (45 partidos con puntaje, premios y goles).
- Entre la app y Supabase, un proxy que **cuenta cada consulta** y le suma **30 ms** (un viaje Vercel → Supabase razonable). Así una ruta que hace 10 consultas en fila se nota aunque la base sea local.

**Límite de la prueba:** el Supabase de mentira atiende una consulta a la vez, así que con 100 usuarios simultáneos la fila de la base es el cuello de botella. Los tiempos con carga sirven para comparar y para ver que nada se rompe, no como cifra de producción. El conteo de consultas sí es exacto.

## Resultados

### Una persona sola (30 ms por consulta)

| Ruta | ms | Consultas a Supabase |
|---|---:|---:|
| `/api/miembro` | 112 | 4 |
| `/api/club` | 75 | 3 |
| `/api/equipos` | 142 | 4 |
| `/api/goles` | 176 | 5 |
| `/api/perfil/temporadas` | 177 | 8 |
| `/api/historial` (lista) | 255 | 10 |
| `/api/historial` (ficha de un jugador) | 281 | 11 |
| `/api/puntaje` | 319 | **15** |
| `/api/admin` perfil_jugador | 315 | 14 |

### Apertura: 100 se inscriben en el mismo segundo

- **Cupos correctos:** exactamente 14 confirmados, 86 en espera, ningún duplicado y ningún confirmado sin uniforme habiendo 14+ con uniforme. La reconciliación de la carrera funciona.
- Todas respondieron 200. Cada inscripción hace ~15 consultas sola y ~30–37 con la carrera (recuento y degradación).
- **Puestos de espera repetidos: 35 a 41 de 86** (ver hallazgo 1).
- **Misma IP:** si los 100 salen por la misma conexión (un wifi, o el mismo NAT del operador), **80 reciben 429** "demasiadas peticiones" (ver hallazgo 3).

### Un confirmado se baja con 86 en espera

**3,8 s y 112 consultas.** Sube el primero y después `renumerarEspera` actualiza la espera **una fila a la vez** (ver hallazgo 4).

### Navegación: 100 abren la app a la vez

700 llamadas al servidor (7 por persona), **todas 200**, sin errores. 5.000 consultas a Supabase: ~7 por llamada.

### Peso de cada pantalla (JS comprimido, primera visita)

| Pantalla | JS KB | Total KB |
|---|---:|---:|
| inicio | 246 | 393 |
| puntaje | 158 | 300 |
| historial | 214 | 357 |
| yo | 228 | 377 |
| admin | 296 | 436 |

Casi todo es la base común: React (~105 KB), el enrutador de Next (~66 KB), el cliente de Supabase (~52 KB). El código propio de cada pantalla es chico (inicio: 11 KB). No es lo primero a atacar.

## Hallazgos, en orden de prioridad

### 1. Puestos de espera repetidos en la apertura (corrección, no solo velocidad)
`siguiente_posicion_espera` lee `MAX(posicion_espera) + 1` y después se inserta: dos que llegan a la vez reciben el mismo número. Además la degradación por carrera pone a todos en `posicion_espera = 1`. Efecto: varios ven "#3" y, cuando se libera un cupo, **quién sube entre los empatados es al azar** (`liberarCupos` y `renumerarEspera` ordenan solo por `posicion_espera`, sin desempate).
- **Arreglo inmediato, sin migración:** desempatar por `created_at` en todo lo que ordena la espera (`liberarCupos`, `renumerarEspera`, la lista del inicio). Así el orden es el de llegada aunque el número se repita.
- **Arreglo de fondo, con migración:** una función `inscribir_en_espera` que toma un candado por partido (`pg_advisory_xact_lock`) y asigna el número e inserta en la misma transacción.

### 2. Dos verificaciones de sesión por cada llamada a la API
El middleware llama `supabase.auth.getUser()` y después `miembroActual()` lo vuelve a llamar: **2 viajes a Supabase Auth en cada petición** (se ve en `--detalle`). En `/api/*` el del middleware sobra, porque la ruta ya verifica. Ahorro: un viaje por llamada, y la mitad de la carga sobre Auth.

### 3. Límite por IP en la inscripción: 20 por minuto
`/api/inscripciones` permite 20 peticiones por minuto **por IP**. En la apertura, los que comparten conexión (wifi de la oficina, o el mismo NAT del operador móvil) chocan: en la prueba, 80 de 100 rebotaron. En Vercel el contador vive en la memoria de cada instancia, así que en la práctica es menos estricto, pero igual puede morder justo en el minuto que importa.
- Arreglo: en rutas con sesión, contar **por usuario** (el id de la cookie) en vez de por IP, o subir el tope de esta ruta.

### 4. Renumerar la espera hace una consulta por persona
`renumerarEspera` hace un `update` por fila: con 86 en espera son 86 viajes a Supabase en fila. Con latencia real de producción, bajarse de un partido lleno puede tardar varios segundos.
- Arreglo: una sola sentencia (`UPDATE … FROM (SELECT id, row_number() …)`) en una función SQL (migración), o como mínimo actualizar solo los que cambian de número.

### 5. Ajustes del club leídos muchas veces en la misma petición
`/api/puntaje` hace **10 consultas a `app_settings`** (una por cada `moduloActivoClub`, `getFaltasGap`, badges, temporada…). Pasa igual, en menor medida, en historial y en el panel.
- Arreglo: leer todos los ajustes del club **una vez por petición** (un cargador que memoriza por petición) o con un caché corto por instancia (10–30 s, que se borra al guardar un ajuste). `/api/puntaje` bajaría de 15 a ~6 consultas.

### 6. El push a los admins se envía antes de responder la inscripción
`pushAdmins(...)` va con `await` antes del `return`: el jugador espera a que salgan los push a los celulares de los admins. Además, en la apertura son **100 notificaciones a cada admin en pocos segundos**.
- Arreglo: enviarlos después de responder (`after()` de `next/server`) y, en la apertura, agruparlos ("12 inscritos en el último minuto").

### 7. Región de Vercel vs. región de Supabase (verificar)
`vercel.json` está vacío: las funciones corren en la región por defecto de Vercel (Washington, `iad1`). **Si el proyecto de Supabase está en otra región** (por ejemplo São Paulo), cada consulta cruza el continente: `/api/puntaje`, con ~10 rondas en fila, pasaría de ~0,3 s a más de 1 s.
- Cómo verlo: Supabase → Project Settings → General → Region; Vercel → Settings → Functions → Region. Si no coinciden, fijar `"regions"` en `vercel.json` a la de Supabase. Es el cambio más barato y puede ser el de mayor impacto.

### 8. El inicio encadena consultas desde el celular
El inicio consulta Supabase directamente desde el teléfono, en cascada: miembro → partidos → inscripciones → equipos → invitados, y en paralelo último partido → inscripciones/premios/puntaje → colores. Son ~6 rondas con la latencia del celular (4G en Colombia → Supabase: 80–150 ms cada una): ~1 s solo en datos.
- Arreglo (más grande): una ruta `/api/inicio` que arme todo en el servidor en paralelo y devuelva una sola respuesta.

## Lo que está bien
- No se sobrevende ningún cupo, ni con 100 a la vez.
- Ninguna ruta falla con carga: 0 errores 500 en 700 peticiones simultáneas.
- No hay Realtime ni sondeos periódicos contra la base: la carga sube solo cuando la gente usa la app.
- Las listas grandes se leen paginadas (`leerTodo`), así que no se cortan en 1.000 filas.
