# Auditoría UX/UI

Hecha mirando la app a 390 × 844 con el arnés de `docs/diseno/arnes` (datos inventados), sobre el commit `dd55101` de `staging`. Los números de línea son de ese commit. Lo de impacto alto y casi todo lo medio se aplicó después. Sigue abierto: puntaje de Configuración en desplegables (U-20), un solo componente de marcador (U-25), avisar al salir de Equipos sin guardar, ver quién no ha votado y deshacer un "quitar".

## 1. Veredicto

1. La mitad nueva (inicio, votación, tarjeta de Yo, lista de Club, menú de abajo) es clara y tiene carácter. El problema no es el diseño, es que **solo llegó a la mitad de la app**.
2. Por dentro, el panel sigue con el estilo viejo: letra de 12 px (344 veces en el código), cajas con borde, emojis de colores y botones hechos a mano.
3. Hay tres fallas que no son de gusto: los mensajes de error **salen fuera de la pantalla**, en Partidos jugados los errores salen **en verde**, y un aviso a **todo el club** sale con un toque, sin preguntar.
4. El color no tiene significado único: ámbar es a la vez aviso, "Admin", espera, un botón normal y "empaté". Y si el club elige rojo, "Promover" y "Remover" se ven iguales.
5. Se arregla con un componente de icono, uno de desplegable, uno de chip y uno de aviso, aplicados en todas partes. No hace falta rediseñar.

## 2. Reglas del sistema visual

**Iconos**
- Un solo componente: SVG de línea, 24 × 24, trazo 2, puntas redondas, `currentColor`. El de referencia es `src/app/admin/page.tsx:274`. Mientras se hacía esta auditoría apareció en el árbol, sin commit, `src/components/Icono.tsx` con el mismo estilo, `CuadroIcono` y `CamisetaEquipo`: usar ese y borrar los demás.
- En filas que llevan a algún lado: dentro del cuadro de 44 px (`--bg-card`, `--primary`, radio 14), como en la lista de Club. En botones: 20 px, antes del texto, del mismo color del texto. En datos sueltos: 16 px en `--text-muted`.
- Un icono nunca trae color propio. Un significado, un dibujo: campana es siempre aviso, camiseta es siempre equipo o uniforme.
- Emoji solo donde es **contenido que el club elige** (reconocimientos y rangos) y en los pulgares de votar. En título, botón, etiqueta, banner o estado vacío, no.
- Los equipos no son corazones ni bolitas: son una camiseta rellena del color del equipo, con borde visible y el nombre al lado.

**Color por significado**

| Color | Significa | No se usa para |
|---|---|---|
| `--primary` | Acción principal, lo seleccionado, tú | "Bien", "confirmado", plata positiva |
| `--pos` | Salió bien, confirmado, subió | Botones |
| `--amber` | Falta algo, en espera | Rol, botones, "empaté" |
| `--red` | Error, bajó, borrar | "Cupo lleno", "en contra" como filtro |
| `--info` | Ausente | Nada más |
| `--mini` | Minitorneo | Rol, votación, mantenimiento |
| `--accent` | Entrada al panel y rol de admin | Avisos |

Nunca `#hex` en un componente, y nunca solo el color: siempre con palabra o icono (con marca roja, `--primary` y `--red` tienen 1.04:1 entre sí).

**Botones**: uno principal por pantalla o tarjeta (`.btn-primary`). El resto, `.btn-ghost`. Borrar, `.btn-danger`, separado de lo demás. Sin `fontSize`, `padding`, `color` ni `borderColor` en línea. Nunca `.btn` solo.

**Banners**: un componente con tres tonos (bien, falta algo, error), icono de línea, texto de 15 px y flecha solo si lleva a algo. La respuesta a una acción va **fija y visible**, no al comienzo de la página.

**Desplegables**: un solo patrón. La fila entera se toca. A la izquierda, icono. A la derecha, el mismo signo. Abierto: título en `--primary`, cuadro del icono relleno de `--primary`, y contenido con fondo `--bg-card`. Siempre `aria-expanded` o `<details>`.

**Filas**: `.fila` (línea, sin caja, mínimo 58 px). Flecha si lleva a otra pantalla, signo si se abre ahí mismo. Acciones dentro de la fila, mínimo 44 × 44.

**Letra y radios**: 15 o 16 px para leer, 13 px mínimo para apoyo. Radios solo de `--r-sm`, `--r-md`, `--r-lg`, `--r-pill` (hoy hay 14 valores distintos en línea).

## 3. Hallazgos

### Impacto alto

**U-01. El resultado de una acción aparece fuera de la pantalla.**
Panel (Partido, Equipos, Jugadores, Avisos) y Yo. El mensaje se pinta al comienzo de la página. Se provocó un error al tocar "Remover" a mitad de la lista: el aviso quedó 1.008 px por encima de lo visible y se borra solo a los 4 segundos. En Yo, "Guardar posiciones" con error tampoco muestra nada.
Importa porque el admin cree que funcionó, o toca otra vez.
Arreglo: aviso fijo encima del menú de abajo, en `<body>` como `ModalOverlay`; los errores no se borran solos.
`src/app/admin/page.tsx:102`, `:153`; `src/app/perfil/page.tsx:120`, `:387`.

**U-02. En Partidos jugados los errores salen en verde.**
El aviso tiene los colores de "bien" escritos fijos. "Error: No se pudo recalcular" se ve como éxito, y además tapa el título y el botón Inicio.
Arreglo: el mismo aviso de U-01, con rojo cuando falla.
`src/components/admin/tabs/TabHistorial.tsx:518-526`.

**U-03. Un toque avisa a todo el club, sin confirmar.**
Mandar un aviso abre con "Todos" marcado y el mensaje ya escrito ("¡Hay cupo en el partido!…"). El botón verde envía de una. Es lo único irreversible del panel que no pregunta.
Arreglo: empezar sin destinatario y sin mensaje, y confirmar con el número: "Vas a avisar a 17 personas".
`src/components/admin/tabs/TabNotifs.tsx:50`, `:52`, `:56`, `:155`.

**U-04. "En espera" y "Remover" miden 14 px de alto y están pegados.**
Partido, lista de inscritos: 27 botones de 54 × 14 y 49 × 14, a 10 px uno del otro, repetidos en cada fila. Con la etiqueta "por…" además chocan con el nombre.
Arreglo: fila limpia que al tocarla se abre con dos botones de 44 px, o un solo botón de más opciones. Es lo que ya se hizo en Partidos jugados.
`src/components/admin/tabs/TabPartidos.tsx:442-486`, `:504-510`.

**U-05. Los emojis de colores siguen en todo el panel.**
Es lo que notó el dueño. En Jugadores: 👕, 🔔, ★, ✈️. En Equipos: 🤍 🖤 🟣 más 🛡️ ⚙️ ⚡ 🧤 🔄 por jugador. En Configuración, un emoji por título. Cada teléfono los dibuja distinto e ignoran el color del club.
Arreglo: `Icono` en todos, según el inventario de la sección 4. `SectionHeader` recibe el emoji como texto y **ignora** el `color` que le mandan: cambiar ese componente arregla unos 18 títulos de una vez.
`src/components/SectionHeader.tsx:10-14`; `src/components/admin/tabs/TabJugadores.tsx:216`, `:220`, `:224`, `:274`; `src/components/admin/tabs/TabEquipos.tsx:21`; `src/lib/posiciones.ts:7-11`.

**U-06. Lo que se abre no se resalta, y hay cinco desplegables distintos.**
Yo y Equipos usan `+` / `−` sin ningún otro cambio. Jugadores y Partido usan ▼/▲ con borde verde. Partidos jugados, ▼ sin borde. Fondo, ▼ a la izquierda. "Puntaje del partido", otra caja.
Arreglo: una regla en CSS para `details[open] > summary.fila` (título en `--primary`) y pasar los demás al mismo patrón.
`src/app/globals.css:359-362`; `src/app/perfil/page.tsx:47`; `src/components/admin/tabs/TabEquipos.tsx:390`, `:443`; `TabHistorial.tsx:559-599`; `TabFondo.tsx:151-160`; `src/components/MatchResultCard.tsx:81-99`.

**U-07. En Equipos nada invita a tocar.**
Marcador y Votación son texto con un `+`. "Sortear", "Cambiar colores", "Guardar" y "Borrar" no tienen icono. La pantalla abre directo con un selector y controles.
Arreglo: icono en cuadro de 44 px en Formación, Marcador y Votación, igual que en Club; icono de 20 px en Sortear (dados), Cambiar colores (dos flechas) y Borrar (caneca).
`src/components/admin/tabs/TabEquipos.tsx:304`, `:369-370`, `:384`, `:391`, `:444`.

**U-08. "Falta tu voto" queda al final del inicio.**
Con votación abierta, la tarjeta sale unos 1.300 px abajo, después de los 13 inscritos, la espera y los invitados. Hay que bajar pantalla y media, y la votación cierra esa noche.
Arreglo: ponerla justo encima del tiquete del próximo partido, más baja y con fondo `--bg-card`, para que no haya dos tarjetas del mismo peso.
`src/app/page.tsx:844-854`; `src/components/EvaluationCTA.tsx`.

**U-09. "Equipos: Confirmados" cuando falta gente por repartir.**
Con un invitado sin equipo, la misma pantalla dice "Falta 1 por repartir" arriba y "✓ Confirmados y guardados" abajo, y Partido marca Equipos como listo.
Importa porque alguien llega a la cancha sin equipo y nadie lo ve.
Arreglo: el estado dice "Falta 1 por repartir" en ámbar, en las dos pantallas.
`src/components/admin/tabs/TabEquipos.tsx:275-277`, `:374-375`; `src/app/admin/page.tsx:283`.

**U-10. Dos botones gris claro con letra lila en Configuración.**
"Recalcular todo" y "Recomprimir avatares" usan `.btn` sin variante y quedan con el fondo gris del navegador: 2.4:1 de contraste, casi no se leen. Son de lo más delicado del panel.
Arreglo: `.btn-ghost`, sin color en línea.
`src/components/admin/tabs/TabAjustes.tsx:671`, `:711`.

**U-11. El mismo color dice cosas distintas.**
- Ámbar: "Panel" y "Admin" (rol), "En espera", "Avisos" (botón), "Abrir evaluaciones" (botón), "Empaté", "por…", nombres en Actividad.
- Lila: superadmin, minitorneo, votación abierta, "Mayor puntaje", mantenimiento.
- Rojo: "Remover", "Lleno", "En contra" como filtro.
- Abrir votación es ámbar en Equipos y lila en Partidos jugados. Cerrarla es rojo en uno y verde en el otro.

Arreglo: la tabla de la sección 2, empezando por los botones.
`src/app/page.tsx:614`; `TabEquipos.tsx:449`, `:459`; `TabHistorial.tsx:973`, `:989`; `TabPartidos.tsx:389`, `:649`, `:682`; `TabJugadores.tsx:219`, `:223`; `TabLog.tsx:99`; `src/app/historial/page.tsx:247`.

**U-12. Con otro color de club, el código de colores se rompe.**
Con marca roja, "Promover" (marca) y "Remover" (rojo) son el mismo color. El fondo positivo y negativo sigue bien, pero quedan bordes verdes fijos.
Arreglo: acciones de texto pasan a botón con icono; borrar todos los `#hex` en línea.
`TabPartidos.tsx:401` (`#14532d`), `:420` (`#1a2a1a`), `:471`, `:527` (`#1a2a3a`); `TabNotifs.tsx:99`, `:165`, `:175`; `TabLog.tsx:71`; `TabFondo.tsx:705`; `src/components/InstallGate.tsx:154`, `:217`; `src/components/MisInvitados.tsx:118`; `src/components/AvisoFoto.tsx:41`; `src/app/globals.css:204`.

### Impacto medio

**U-13. Dos toques y dos ventanas para editar a alguien.**
Jugadores: tocar la fila abre un solo botón, "Ver ficha de…"; ahí se abre la ficha, y "Editar" abre otra ventana. El desplegable no aporta nada.
Arreglo: tocar la fila abre la ficha. Flecha en vez de ▼.
`TabJugadores.tsx:257-309`.

**U-14. Las ventanas no se pueden cerrar tocando afuera ni arriba.**
No hay ✕. En "Editar jugador", "Cerrar" queda a mitad del contenido, entre "Enviar enlace" y "Zona de riesgo". `ModalOverlay` tampoco tiene `role="dialog"`.
Arreglo: cabecera fija con título y ✕ de 44 px en `ModalOverlay`; toque afuera cierra solo si no hay cambios escritos.
`src/components/ModalOverlay.tsx:14-26`; `TabJugadores.tsx:407`.

**U-15. El aviso de instalar antes de inscribirse no tiene salida visible.**
Obliga a esperar 10 segundos con "Espera 10s…". Solo se cierra tocando fuera, y nada lo dice. Además no usa `ModalOverlay`, que es regla del proyecto. (Leído en el código; no se capturó este paso.)
Arreglo: ✕ visible y el botón activo desde el comienzo.
`src/components/InstallGate.tsx:319-393`.

**U-16. "Panel" en el inicio es una palabra suelta de 12 px.**
No parece un botón, no tiene icono y es del mismo ámbar que un aviso. La campana de al lado es un emoji con borde ámbar.
Arreglo: `.btn-ghost` con icono, igual al "Inicio" del panel; campana de línea.
`src/app/page.tsx:613-622`.

**U-17. Fondo quedó con el diseño anterior.**
Esquinas de 4 px, opciones de 30 px de alto en minúscula ("se recogió", "no se recogió", "pendiente"), borrar de unos 24 px pegado al monto, filas de 36 px. La lista entera en borde ámbar deja de avisar.
Arreglo: `.fila`, `Segmentado` para las tres opciones y ámbar solo en el texto "sin registrar".
`TabFondo.tsx:184`, `:198`, `:290`, `:313-324`, `:359-371`.

**U-18. Hay más de seis formas de "elegir una opción".**
`Segmentado` blanco; formación rellena de marca; chips de Jugadores con borde; chips de Avisos y de Actividad rellenos, con letra negra; opciones cuadradas en Agregar jugador, Partidos jugados y Fondo; pestañas subrayadas en Recuperar.
Arreglo: `Segmentado` para una de pocas; un solo `Chip` para filtros, relleno de `--primary` al elegirlo.
`TabJugadores.tsx:23`; `TabNotifs.tsx:92`; `TabLog.tsx:64`; `TabHistorial.tsx:727`, `:772`; `TabFondo.tsx`; `src/app/recuperar/page.tsx`; `src/app/puntaje/page.tsx:287`.

**U-19. El jugador elegido en la cancha casi no se nota.**
Solo cambia el aro de 2 px, de blanco a marca. Y el aro negro del equipo Negro tiene 1.7:1 contra la cancha. La barra flotante puede tapar a jugadores que hay que tocar.
Arreglo: ficha elegida rellena de `--primary` y un poco más grande, las demás bajan de intensidad; aro negro con borde claro; barra más baja, de una línea.
`src/components/Cancha.tsx:56-60`; `TabEquipos.tsx:327-337`.

**U-20. Configuración → Puntaje es interminable.**
Unos 5.700 px con siete bloques: insignias, rangos, quórum, recalcular, recomprimir fotos, faltas, pulgares y juego. "Recomprimir avatares" no tiene que ver con puntaje, y "Configuración de juego" (cupos, horas) tampoco. Unos campos se guardan solos y otros tienen botón.
Arreglo: cada bloque en un desplegable cerrado; mantenimiento va a "Revisar", y juego va a "Club". Decir "Guardado" al lado de lo que se guarda solo.
`TabAjustes.tsx:574`, `:652`, `:690`, `:729`, `:760`, `:791`.

**U-21. Botones por debajo de 44 px.**

| Dónde | Tamaño | Archivo |
|---|---|---|
| Interruptores (toda Configuración) | 44 × 24 | `src/components/admin/ToggleSwitch.tsx:14-15` |
| Sube / Baja / Nada y × de insignias | 54 × 28, 29 × 27 | `RatingConfigEditor.tsx:118-146`, `:286` |
| Filtros de Actividad | 55 × 26 | `TabLog.tsx:69` |
| "¿De dónde sale?" del Fondo | 103 × 16 | `TabFondo.tsx:151` |
| "editar" del marcador | 30 × 14 | `TabHistorial.tsx:889` |
| × de quitar reconocimiento | unos 16 px | `TabHistorial.tsx:620` |
| Reencuadrar, confirmado / espera | 122 × 34, 82 × 30 | `TabHistorial.tsx:685`, `:772` |
| "En realidad no se jugó" | 117 × 14 | `CierrePartidoCard.tsx:268` |
| Enlaces de login, registro y recuperar | 14 de alto | `src/app/login/page.tsx:116-121`, `registro/page.tsx`, `recuperar/page.tsx` |
| Pestañas de recuperar | 175 × 36 | `src/app/recuperar/page.tsx` |
| "Continuar en el navegador" | 159 × 26 | `InstallGate.tsx:299` |
| "Eliminar jugador" | 300 × 32 | `TabJugadores.tsx:443` |

**U-22. Los interruptores no dicen qué son.**
Sin `role="switch"`, sin nombre y sin estado: un lector de pantalla dice "botón" 30 veces. En Avisos, las dos columnas solo tienen 📧 y 🔔 arriba, que se pierden al bajar.
Arreglo: `role="switch"`, `aria-checked`, `aria-label`; escribir "Correo" y "Celular", y fijar esa cabecera.
`ToggleSwitch.tsx`; `TabAjustes.tsx:394-410`.

**U-23. Textos técnicos o en inglés.**
- "Cron schedule", "Disparar cron manualmente", "0 15 * * *": `TabAjustes.tsx:885-906` → "Revisión diaria", "Correr la revisión ahora".
- "La tabla push_subscriptions…", nombres de variables del servidor: `TabNotifs.tsx:22-28`, `:174-194` → quitar de la pantalla de mandar avisos.
- "badges", "rating", "evaluaciones", "dashboard", "push", "ban", "LOG": `TabEquipos.tsx:450-467`, `TabHistorial.tsx:595`, `:702`, `:976-994`, `TabJugadores.tsx:432`, `evaluar/[partido_id]/page.tsx:323` → reconocimientos, puntaje, votación, inicio, aviso, suspensión, actividad.
- Una misma cosa se llama reconocimiento, insignia, badge y premio. Escoger **reconocimiento**.
- "Votación" en Equipos, "Evaluaciones" en Partidos jugados. Escoger **votación**.
- "Forzar notif apertura" → "Avisar ya que abrieron": `TabPartidos.tsx:395`.

**U-24. "Abrir" y "Reabrir" votación aparecen juntos antes de jugar.**
Equipos muestra "Abrir evaluaciones" y "↩ Reabrir (deshacer cierre)" en un partido que nunca se votó.
Arreglo: un solo botón según el estado, y apagado hasta que se juegue.
`TabEquipos.tsx:447-457`.

**U-25. La misma tarea vive en tres sitios, distinta en cada uno.**
Marcador: tarjeta de cierre, Equipos y Partidos jugados, con tres formularios y tres dibujos de equipo (🤍🖤, ⬜⬛, 🟣💜). Votación: Equipos y Partidos jugados.
Arreglo: un componente `Marcador`. En Equipos, dejar solo lo de armar equipos.
`CierrePartidoCard.tsx:200-225`; `TabEquipos.tsx:390-440`; `TabHistorial.tsx:904-957`.

**U-26. Vacíos y errores que confunden.**
- Si la lista de jugadores no carga, dice "Miembros activos (0)" y "Nadie cumple con esos filtros", sin filtros puestos y sin "Reintentar": `TabJugadores.tsx:238`.
- Equipos sin partidos creados dice "Selecciona un partido", y no hay ninguno. Falta "Crear partido": `TabEquipos.tsx:266-269`.
- Un partido que no existe dice "Votación cerrada": `evaluar/[partido_id]/page.tsx:253`.
- Los errores de Puntaje e Historia salen en ámbar, no en rojo, y sin reintentar: `puntaje/page.tsx:157`, `historial/page.tsx:311`.
- En Historia, partidos que aún no se juegan salen vacíos, sin decir por qué: el arnés los muestra; confirmar con la API real.

**U-27. Partido: la información principal compite con la repetida.**
Arriba están las etapas del martes 3; debajo, el martes 3 otra vez en "Próximos partidos" con otros datos. "Inscripciones", "Partido" y "Votación" parecen filas tocables como "Equipos", pero no lo son.
Arreglo: flecha solo en las que llevan a algo, y que Inscripciones abra la lista de ese partido.
`src/app/admin/page.tsx:279-303`.

### Impacto bajo

**U-28. Login, registro, recuperar y "ya votaste" quedaron con letra de 12 px.** Los estados finales usan ⏰ 🚫 ✅ 🎉 ⚽ 📭 gigantes. Registro pinta el nombre del club todo blanco y Login con la segunda palabra en color. `src/app/login/page.tsx:77`, `:115`; `registro/page.tsx:135`, `:153`; `evaluar/[partido_id]/page.tsx:256-327`.

**U-29. No se ve qué está enfocado.** Los campos quitan el contorno y solo cambian el borde; `textarea` ni eso. No hay `:focus-visible` en toda la app. `src/app/globals.css:137`, `:140`.

**U-30. "Saltar" es el botón más llamativo de la votación.** Relleno de color del club antes de elegir a alguien. Debería ser `.btn-ghost` y volverse principal al votar. `evaluar/[partido_id]/page.tsx:403`.

**U-31. "Nombre de usuario" es un desplegable que solo dice que no se puede cambiar.** Sobra: el nombre ya está en la tarjeta. `src/app/perfil/page.tsx:566-577`.

**U-32. "Salir" de la lista de espera se confunde con cerrar sesión.** Es la misma queja que ya hubo con el panel. "Salir de la espera". `src/app/page.tsx:758`.

**U-33. "Quieren entrar" muestra la IP a primera vista.** Es ruido y dato personal. Dejarla en Actividad. `src/app/admin/page.tsx:187`.

**U-34. La casilla de "Portero fijo" es la del navegador**, blanca y cuadrada; en el resto son interruptores. Al agregar invitado, la casilla mide 13 px. `TabEquipos.tsx:351`; `src/components/MisInvitados.tsx`.

**U-35. Las fechas del panel salen de tres formas**: "martes · 2026-11-03", "3 nov", "8/11 9:55". `TabPartidos.tsx:656`, `:687`, y la ventana Editar partido.

### Lo que falta de verdad

- **Buscar jugador por nombre** en Jugadores: con más de 30 miembros hay que bajar (`TabJugadores.tsx:213`).
- **Deshacer** al remover a alguien, en vez de solo confirmar (`TabPartidos.tsx:478`).
- **"Quedan cambios sin guardar"** al salir de Equipos: el borrador se pierde al cambiar de sección (`src/app/admin/page.tsx:137`, `TabEquipos.tsx:32-36`; leído en el código, no probado).
- **Ver quién no ha votado**, para recordárselo: hoy solo sale "0 de 14 votaron" (`TabHistorial.tsx:969`).

## 4. Inventario de iconos

Acción: **Línea** = cambiar por `Icono`; **Quitar** = basta el texto; **Queda** = es contenido o ya está bien.

### SVG que ya existen (quedan)

| Archivo:línea | Qué es |
|---|---|
| `src/app/admin/page.tsx:28-39`, `:148`, `:275` | Menú, lista de Club, botón Inicio. **La referencia** |
| `src/components/MenuInferior.tsx:9-12`, `:32` | Menú del jugador. Repite el SVG: usar `Icono` |
| `src/components/InstallGate.tsx:118`, `:134` | Compartir de iOS y menú de Android |
| `src/components/Cancha.tsx:33`, `src/app/perfil/page.tsx:65` | Líneas de la cancha, gráfica del puntaje (no son iconos) |

### Jugador

| Archivo:línea | Símbolo | Acción |
|---|---|---|
| `src/app/page.tsx:620` | 🔔 activar avisos | Línea: campana |
| `src/app/page.tsx:697`, `:732` | 🏆 Minitorneo | Línea: copa |
| `src/app/historial/page.tsx:314` | 📭 vacío | Línea: calendario |
| `src/app/historial/page.tsx:327` | 🏆 Minitorneo | Línea: copa |
| `src/app/perfil/page.tsx:357` | ✓ en mensaje | Quitar |
| `src/app/perfil/page.tsx:446` | Emoji del reconocimiento | Queda |
| `src/app/perfil/page.tsx:447` | × veces | Queda (es texto) |
| `src/app/perfil/page.tsx:456` | → | Línea: flecha |
| `src/app/perfil/page.tsx:485` | ✈️ ausente | Línea: avión |
| `src/app/perfil/page.tsx:549` | Emoji de posición | Línea: ver `posiciones.ts` |
| `src/app/perfil/page.tsx:583` | ✉ | Línea: sobre |
| `src/app/puntaje/page.tsx:158` | ← | Línea: flecha |
| `src/app/puntaje/page.tsx:253` | 3.42 → 3.44 | Queda (es texto) |
| `src/app/puntaje/page.tsx:288` | 🏆 Minitorneo | Línea: copa |
| `src/app/puntaje/page.tsx:316` | Emoji del reconocimiento | Queda |
| `src/app/puntaje/page.tsx:327-328`, `:359-361` | 👍 👎 | Queda (igual a lo que se vota) |
| `src/app/evaluar/[partido_id]/page.tsx:104`, `:261`, `:274`, `:283`, `:310`, `:327`, `:416` | ← | Línea: flecha |
| `src/app/evaluar/[partido_id]/page.tsx:256`, `:269`, `:290` | ⏰ 🚫 ✅ gigantes | Línea: reloj, prohibido, visto |
| `src/app/evaluar/[partido_id]/page.tsx:317` | 🎉 | Quitar: ya existe `festejo()` |
| `src/app/evaluar/[partido_id]/page.tsx:367` | Emoji de la pregunta | Queda |
| `src/app/evaluar/[partido_id]/page.tsx:393` | 👍 👎 en el texto | Queda |
| `src/components/ThumbsRater.tsx:64-66` | 👍 😐 👎 | Queda |
| `src/components/AvisoFoto.tsx:63`, `:65` | 📸 → | Línea: cámara, flecha |
| `src/components/MatchResultCard.tsx:98` | ▲▼ | Línea: signo del desplegable |
| `src/components/MatchResultCard.tsx:126` | → | Línea: flecha |
| `src/components/MatchResultCard.tsx:249-251`, `:269`, `:271` | 🤍 🖤 💜 | Línea: camiseta rellena |
| `src/components/MisInvitados.tsx:122`, `:134` | ✓ ✕ | "Va", y línea: caneca |
| `src/components/InvitadosGuardados.tsx:149` | ✕ | Línea: caneca |
| `src/components/PullToRefresh.tsx:74` | ↻ ↓ | Línea: actualizar |
| `src/components/InstallGate.tsx:95-97` | 🔔 ⚡ 📱 | Línea: campana, rayo, teléfono |
| `src/components/InstallGate.tsx:169`, `:221`, `:283`, `:362` | 📲 📲 📲 🔔 | Línea: descargar, campana |
| `src/components/InstallGate.tsx:186`, `:194`, `:388` | ↓ ↑ → | Línea: flecha |
| `src/app/registro/page.tsx:135` | ⚽ gigante | Línea: visto |
| `src/app/recuperar/page.tsx:123`, `:166` | ✓ | Línea: visto |
| `src/app/recuperar/page.tsx:128`, `:171`, `:201` | ← | Línea: flecha |
| `src/app/clubes/page.tsx:11` | → | Línea: flecha |
| `src/app/plataforma/page.tsx:68` | ✓ | Quitar |

### Panel

| Archivo:línea | Símbolo | Acción |
|---|---|---|
| `src/app/admin/page.tsx:145` | ← | Línea: flecha |
| `src/app/admin/page.tsx:172`, `:213`, `:283` | → | Línea: flecha |
| `src/components/admin/CierrePartidoCard.tsx:150` | ✓ en mensaje | Quitar |
| `src/components/admin/CierrePartidoCard.tsx:163` | ✅ ⚽ | Línea: silbato o reloj |
| `src/components/admin/CierrePartidoCard.tsx:203-205`, `:216`, `:221` | ⬜ ⬛ 🟣 🤍 🖤 | Línea: camiseta rellena |
| `src/components/admin/CierrePartidoCard.tsx:239` | 📷 | Línea: cámara |
| `src/components/admin/PerfilJugadorModal.tsx:126`, `:193` | ✈️ | Línea: avión |
| `src/components/admin/PerfilJugadorModal.tsx:138` | 🔥 | Quitar |
| `src/components/admin/PerfilJugadorModal.tsx:210` | ★ | Quitar: la etiqueta ya lo dice |
| `src/components/admin/PerfilJugadorModal.tsx:257` | × veces | Queda (es texto) |
| `src/components/admin/ColoresClub.tsx:53` | 🎨 | Línea: gota |
| `src/components/admin/ColoresClub.tsx:123` | ✓ ⚠ | Línea: visto, alerta |
| `src/components/admin/RatingConfigEditor.tsx:53`, `:195` | 🏅 ⚽ al añadir | Queda (lo cambia el club) |
| `src/components/admin/RatingConfigEditor.tsx:88`, `:219` | 🏅 ⭐ títulos | Línea: medalla, barras |
| `src/components/admin/RatingConfigEditor.tsx:144`, `:294` | × | Línea: caneca |
| `src/components/admin/tabs/TabAjustes.tsx:387` | 🔔 | Línea: campana |
| `src/components/admin/tabs/TabAjustes.tsx:394-395` | 📧 🔔 columnas | "Correo" y "Celular" |
| `src/components/admin/tabs/TabAjustes.tsx:425` | 🧩 | Línea: interruptores |
| `src/components/admin/tabs/TabAjustes.tsx:451` | ⚽ | Línea: escudo |
| `src/components/admin/tabs/TabAjustes.tsx:495` | 🎟️ | Línea: persona con + |
| `src/components/admin/tabs/TabAjustes.tsx:517` | 💰 | Línea: billetera (la de Club) |
| `src/components/admin/tabs/TabAjustes.tsx:545` | 📍 | Línea: ubicación |
| `src/components/admin/tabs/TabAjustes.tsx:574` | 🏅 | Línea: medalla |
| `src/components/admin/tabs/TabAjustes.tsx:652`, `:674` | ♻️ | Línea: actualizar, una sola vez |
| `src/components/admin/tabs/TabAjustes.tsx:690`, `:714` | 🗜️ | Línea: imagen, una sola vez |
| `src/components/admin/tabs/TabAjustes.tsx:729` | 📉 | Línea: calendario con × |
| `src/components/admin/tabs/TabAjustes.tsx:760` | 👍 título | Línea: pulgar |
| `src/components/admin/tabs/TabAjustes.tsx:762-763` | 👍 👎 en el texto | Queda |
| `src/components/admin/tabs/TabAjustes.tsx:791` | 🎮 | Línea: cancha (la del menú) |
| `src/components/admin/tabs/TabAjustes.tsx:824`, `:856`, `:865` | 📧 🔬 🔔 | Línea: sobre, pulso, campana |
| `src/components/admin/tabs/TabAjustes.tsx:849`, `:874`, `:894` | ✓ ✕ | Usar el banner común |
| `src/components/admin/tabs/TabAjustes.tsx:885`, `:903`, `:906` | ▶ ⏱ → | Línea: reproducir, reloj; quitar flecha |
| `src/components/admin/tabs/TabEquipos.tsx:21`, `:260`, `:286`, `:396-398`, `:418`, `:426` | 🤍 🖤 🟣 | Línea: camiseta rellena. En el `<select>`, palabras |
| `src/components/admin/tabs/TabEquipos.tsx:261`, `:375` | ✓ | "confirmado" en el select; línea: visto en el botón |
| `src/components/admin/tabs/TabEquipos.tsx:283` | Emoji de posición | Quitar: poner la palabra |
| `src/components/admin/tabs/TabEquipos.tsx:450`, `:454`, `:460` | 📊 ↩ 🏅 | Línea: urna o voto, deshacer, medalla |
| `src/components/admin/tabs/TabFondo.tsx:21` | 🥇 🥈 🥉 | Quitar: usar 1, 2, 3, como en Puntaje |
| `src/components/admin/tabs/TabFondo.tsx:159` | ▲▼ | Línea: signo del desplegable |
| `src/components/admin/tabs/TabFondo.tsx:189-190`, `:203` | ⚠ ⏳ → | Línea: alerta, reloj, flecha |
| `src/components/admin/tabs/TabFondo.tsx:301`, `:379` | 👤 | Línea: persona |
| `src/components/admin/tabs/TabFondo.tsx:323` | ✕ | Línea: caneca |
| `src/components/admin/tabs/TabFondo.tsx:545`, `:552` | ➕ ⚖ | Línea: más, balanza |
| `src/components/admin/tabs/TabHistorial.tsx:74-76`, `:574`, `:582`, `:887`, `:907-909`, `:932`, `:941` | 🤍 🖤 💜 🟣 ⬜ ⬛ | Línea: camiseta rellena; copa para minitorneo |
| `src/components/admin/tabs/TabHistorial.tsx:110` | ⏳ | Quitar |
| `src/components/admin/tabs/TabHistorial.tsx:306`, `:332`, `:374`, `:398`, `:410`, `:468`, `:485`, `:496` | ✓ en mensajes | Quitar: lo pone el banner |
| `src/components/admin/tabs/TabHistorial.tsx:532`, `:843` | ↻ | Línea: actualizar |
| `src/components/admin/tabs/TabHistorial.tsx:595` | "Eval ✓" | "Votando" |
| `src/components/admin/tabs/TabHistorial.tsx:597` | ▲▼ | Línea: signo del desplegable |
| `src/components/admin/tabs/TabHistorial.tsx:612` | Emoji del reconocimiento | Queda |
| `src/components/admin/tabs/TabHistorial.tsx:630` | × | Línea: cerrar |
| `src/components/admin/tabs/TabHistorial.tsx:671`, `:697` | 📷 ✂️ | Línea: cámara, recortar |
| `src/components/admin/tabs/TabHistorial.tsx:740`, `:827` | + − ⇄ | Línea: más, menos, dos flechas |
| `src/components/admin/tabs/TabHistorial.tsx:863` | ✓ | Línea: visto |
| `src/components/admin/tabs/TabHistorial.tsx:968`, `:976`, `:991` | 📊 🏅 | Línea: voto, medalla |
| `src/components/admin/tabs/TabJugadores.tsx:216`, `:385` | 👕 | Línea: camiseta (la del menú) |
| `src/components/admin/tabs/TabJugadores.tsx:220`, `:274` | 🔔 | Línea: campana (la de Club) |
| `src/components/admin/tabs/TabJugadores.tsx:224`, `:277` | ★ | Línea: barras en el filtro; quitar en la fila |
| `src/components/admin/tabs/TabJugadores.tsx:288`, `:335` | ✈️ | Línea: avión |
| `src/components/admin/tabs/TabJugadores.tsx:293` | ▲▼ | Línea: flecha (ver U-13) |
| `src/components/admin/tabs/TabJugadores.tsx:421`, `:448` | ↑ Cancelar | Quitar |
| `src/components/admin/tabs/TabLog.tsx:50` | ↻ | Línea: actualizar |
| `src/components/admin/tabs/TabNotifs.tsx:11-19` | 🙋 ⚠️ ✅ 📋 ⏰ 🔔 🎭 ⚽ 📊 | Quitar |
| `src/components/admin/tabs/TabNotifs.tsx:23` | 🔔 en el texto | Quitar: ese botón ya no tiene texto |
| `src/components/admin/tabs/TabNotifs.tsx:32-37` | 🌐 🛡️ ✅ ⏳ ⚽ 👤 | Quitar: seis chips, basta la palabra |
| `src/components/admin/tabs/TabNotifs.tsx:50` | ⚽ en el mensaje | Queda: es contenido del aviso |
| `src/components/admin/tabs/TabPartidos.tsx:269` | ✓ en mensaje | Quitar |
| `src/components/admin/tabs/TabPartidos.tsx:395`, `:656`, `:684` | 🔔 | Línea: campana |
| `src/components/admin/tabs/TabPartidos.tsx:424`, `:498`, `:542` | ✓ | Línea: visto |
| `src/components/admin/tabs/TabPartidos.tsx:559` | 📋 | Línea: copiar |
| `src/components/admin/tabs/TabPartidos.tsx:632`, `:914`, `:983` | 🟣 ⚽ | Línea: copa y cancha |
| `src/components/admin/tabs/TabPartidos.tsx:636`, `:702`, `:968` | 🔁 | Línea: repetir |
| `src/components/admin/tabs/TabPartidos.tsx:644` | 📍 | Línea: ubicación |
| `src/components/admin/tabs/TabPartidos.tsx:660` | ▲▼ | Línea: signo del desplegable |
| `src/components/admin/tabs/TabPartidos.tsx:672`, `:691` | ✏️ ✕ | Línea: lápiz, caneca |
| `src/components/admin/tabs/TabPartidos.tsx:722-723`, `:934`, `:978`, `:1014` | 📣 ⏰ 🔔 | Línea: campana, reloj |
| `src/components/admin/tabs/TabPartidos.tsx:956` | ⚠️ | Usar el banner común |

### Compartidos

| Archivo:línea | Símbolo | Acción |
|---|---|---|
| `src/app/globals.css:361-362` | `+` `−` de los desplegables | Queda, o flecha; pero el mismo en todas partes |
| `src/lib/posiciones.ts:7-15` | 🧤 🛡️ ⚙️ ⚡ 🔄 | Línea: guante, escudo, ruedas, rayo, flechas. Son fijos, no los elige el club |
| `src/lib/categorias.ts:20-27`, `:89`, `:110` | Reconocimientos | Queda |
| `src/lib/tier.ts:41-46`, `:67`, `:88` | Rangos | Queda |
| `src/lib/puntaje.ts:135-185`, `src/lib/reconocimientos.ts:52` | 👍 👎 × | Queda (el código los lee para explicar el puntaje: no cambiarlos) |
| `src/lib/email.ts`, `src/lib/alineacion.ts:107`, `:119`, `src/lib/invitados.ts:60`, `src/lib/partidoCierre.ts:71` | Correos y avisos al celular | Queda: ahí no se puede usar SVG |

Con unos 30 dibujos alcanza: flecha, signo, visto, alerta, cerrar, más, menos, caneca, lápiz, copiar, campana, reloj, actualizar, repetir, deshacer, cámara, recortar, camiseta, cancha, copa, medalla, persona, avión, sobre, ubicación, billetera, voto, dos flechas, dados, escudo.

## 5. Lo que está bien y no se debe tocar

- El **tiquete** del inicio: día, cancha, cupos y una sola acción. Es la mejor pantalla.
- La **votación** de una pregunta por pantalla, con progreso y opciones grandes que se rellenan al elegir.
- La **tarjeta de Yo** y "Tu puesto" en Puntaje, con tu fila resaltada.
- La **lista de Club** y el **menú de abajo**: son la referencia de todo lo demás.
- El botón **Inicio** del panel y la flecha para volver a Club.
- **`Segmentado`**: claro y con buen tamaño.
- La **cancha** con formación, banca numerada y botones de más y menos.
- El **resultado del simulador** pegado arriba mientras se tocan opciones.
- Eliminar un jugador pide **escribir el nombre**. Y al soltar el cupo se avisa que salen los invitados.
- La **derivación de colores** de `src/lib/tema.ts`: las superficies y el texto aguantaron bien el tema rojo.
- Campos de 16 px, sin desborde lateral: el ancho dio 390 en todas las capturas.

## 6. Orden sugerido

1. U-01, U-02, U-03, U-09, U-10: evitan errores y son cambios pequeños.
2. U-04 y U-21: lo que hoy no se puede tocar bien.
3. U-05, U-06, U-07: iconos y desplegables, lo que pidió el dueño.
4. U-11, U-12, U-17, U-18: color y piezas repetidas.
5. El resto.

## 7. Qué no se pudo ver

- **Safari de iPhone**: todo se miró en Chromium con tamaño de celular.
- Fondo y Actividad **con movimientos**: los datos falsos vienen vacíos. Se revisaron leyendo el código.
- La ventana de recorte de foto, la promoción de la espera con cambio de jugador, el modal de instalar antes de inscribirse, "Estás suspendido", cambiar contraseña desde el enlace, registro exitoso, y Plataforma con permisos: solo leídos en el código, o sin revisar a fondo.
- Dos datos raros que pueden ser del arnés y conviene mirar en la app real: todos los inscritos salen con la etiqueta "por (ellos mismos)", y Partidos jugados dice "0 jugadores" en la fila y "14 confirmados" al abrirla.
- La tarjeta "¿Se jugó?", los vacíos y los errores se forzaron con respuestas simuladas.
- El tema alterno se probó en Inicio, Partido y Equipos, no en todas las pantallas.
