# Qué hacen otras apps de fútbol y qué nos conviene

Investigación del 2026-12-28. Lo nuestro sale de `docs/perfiles/` y del código; si algún botón ya se quitó después, manda la app.

**Cómo leer las fuentes.** Un enlace normal es una página que se leyó (casi siempre la ficha de la tienda o la ayuda oficial: es lo que la app *dice* que hace, no se probó). **(b)** es algo visto solo en resultados de búsqueda, sin abrir la página. Por qué nos sirve, el esfuerzo y el orden son **opinión nuestra**.

**En una frase:** ya tenemos lo difícil (cupos, espera, equipos, votación); faltan cosas pequeñas de todos los días: decir "no voy", mandar el partido a WhatsApp, fijos de cada semana y saber quién pagó.

## 1. Lo que nos falta y sería útil

De mejor a peor relación entre valor y esfuerzo.

| # | Qué es | Quién lo tiene | Por qué le sirve a un grupo semanal | Esfuerzo | ¿Tabla nueva? |
|---|---|---|---|---|---|
| 1 | **Mandar el partido a WhatsApp**: fecha, cancha, lista, cupos y enlace para anotarse. Hoy solo el admin puede "Copiar lista", y va sin enlace | [Sale y Termina](https://apps.apple.com/app/id6757623662) y [Chega+](https://apps.apple.com/BR/app/id1084859198) invitan con enlace por WhatsApp | El grupo ya vive en WhatsApp. No hay que pelear con eso: hay que traer a la gente desde ahí | Chico | No |
| 2 | **Agregar al calendario y abrir la cancha en el mapa** | Calendario: [Plei](https://apps.apple.com/us/app/id1225575821), [TeamSnap](https://helpme.teamsnap.com/article/128-subscribe-to-a-team-schedule). Mapa: [Spond](https://help.spond.com/en/articles/25935-what-are-the-event-settings) | Menos "¿a qué hora era?" y menos gente perdida, sobre todo invitados | Chico | No |
| 3 | **"Esta vez no voy"**. Hoy, si alguien no se anota, no se sabe si no puede o si no vio el aviso. Con la respuesta, el recordatorio va solo a quien no ha contestado | [Spond](https://help.spond.com/app/en/articles/129730-features-in-events): se puede rechazar, y recuerda solo a quien no respondió | El admin sabe con quién cuenta y se deja de insistir al que ya dijo que no | Medio | No; revisar cómo se guarda la respuesta |
| 4 | **Hora límite para soltar el cupo**. Hoy se puede salir hasta la hora del partido. Después del límite: aviso claro a los admins y a la espera, sin multa | [Spond](https://help.spond.com/en/articles/25935-what-are-the-event-settings) (fecha límite), [Fubles](https://www.ilpost.it/2015/04/21/calcetto-fubles/) (cuatro horas, según un artículo de 2015) | El que se baja a última hora es lo que más daña un partido. Cada club pone su hora, o ninguna | Chico | No, es un ajuste |
| 5 | **Fijos de cada semana**: entran solos cuando abre la inscripción y solo avisan si no van | [Chega+](https://apps.apple.com/BR/app/id1084859198) y [Appito](https://apps.apple.com/BR/app/id1054372715) separan fijos y ocasionales; [Spond](https://help.spond.com/app/en/articles/129730-features-in-events) puede inscribir a todos solo | Muchos grupos son "los de siempre" más unos cuantos. En Appito hay una queja (2017) por tener que confirmar otra vez cada semana. Apagado por defecto: a otros les gusta el orden de llegada | Medio | No, un dato por jugador |
| 6 | **Quién ya pagó su parte**: una marca por jugador y partido. Solo anotar, sin cobrar. Hoy el Fondo registra lo recogido por partido, no por persona | [Appito](https://apps.apple.com/BR/app/id1054372715), [SportEasy](https://apps.apple.com/es/app/sporteasy/id599931266) | Alguien pone la plata de la cancha y luego persigue a trece. Va dentro del módulo Fondo | Medio | Sí, o un dato por inscripción |
| 7 | **Repartir equipos parejos con un toque**, y el admin corrige. Hoy el reparto es a mano; "Sortear" solo decide titulares y banca | [Sivoy](https://apps.apple.com/mx/app/sivoy/id6443781704) (nivel y posición), [Chega+](https://apps.apple.com/BR/app/id1084859198) (posición y nota) | Es de lo que más ofrecen las apps parecidas. **Ojo: aquí se quitó el reparto automático a propósito el 2026-12-27.** Si vuelve, que sea un botón simple, sin inteligencia artificial y nunca solo. Lo decide el dueño | Medio | No |
| 8 | **Marcar quién no llegó**. Hoy "falta" es no haberse anotado; quien se anota y no aparece no queda registrado | [Fubles](https://www.ilpost.it/2015/04/21/calcetto-fubles/), [FC Urban](https://intercom.help/fcurban/en/articles/6525436-no-show) (este cobra) | Ayuda a decidir a quién darle cupo. Que lo vea solo el admin, para no volverlo escarnio | Medio | No, un dato por inscripción |
| 9 | **Goles por jugador** y tabla de goleadores | [Chega+](https://apps.apple.com/BR/app/id1084859198), [Mejenga](https://apps.apple.com/app/mejenga/id6757822337), [SportEasy](https://apps.apple.com/es/app/sporteasy/id599931266) | Es lo que más se discute después de jugar. Solo sirve si alguien los anota: interruptor apagado y sin contar para el puntaje | Medio | Sí |
| 10 | **Quién lleva qué**: balón, petos, agua, o quién reservó | [Spond](https://help.spond.com/en/articles/25935-what-are-the-event-settings) (tareas) | Evita llegar sin balón donde la cancha no lo presta. Empezar con una nota libre en el partido, no con un sistema de tareas | Chico | No, un dato por partido |

**Por dónde empezar:** 1, 2, 4 y 10 son cortas y no cambian la forma de jugar. Después 3 y 5, que van juntas.

## 2. Lo que sobra o estorba a un grupo nuevo

### Quitar
- **"Jugadores editan su usuario".** El interruptor no hace nada: no hay pantalla para cambiar el usuario.
- **"Disparar cron" y el texto con su horario.** Eso ya corre solo cada minuto. A quien administra un club no le dice nada, y puede mandar avisos reales sin querer.
- **"Recomprimir avatares".** Fue un arreglo de una sola vez para fotos viejas.
- **Correo de prueba a cualquier dirección.** Basta con una prueba dirigida a uno mismo.
- **La IP de cada persona en las pantallas.** Un organizador no la necesita, y es un dato personal. Se puede conservar por seguridad, sin mostrarla.

### Esconder en "Avanzado"
- **Votos mínimos, votantes mínimos, piso del ganador, pulgares por escalón y faltas antes de restar.** Son perillas de nuestro grupo. Un grupo de 10 personas difícilmente llega a 8 votantes: mejor que la app lo calcule según cuántos jugaron.
- **Recalcular todos los puntajes.** Reescribe la historia de todo el club; no debe estar junto a ajustes normales.
- **Rangos de puntaje y edición de reconocimientos.** Lindos, pero nadie los necesita el primer día.
- **Cuadro completo de correo y notificación por evento.** Mostrar pocas opciones ("avisos del partido", "avisos al admin") y el detalle en Avanzado.
- **"Forzar notif apertura".** Es útil, pero con otro nombre ("Avisar ahora que abrió") y pidiendo confirmación.

### Dejar apagado: caprichos con interruptor
- **Uniforme.** Quien no lo tiene va a la espera aunque sobren cupos; un grupo nuevo lo vería como una falla. Un [directorio de canchas de Colombia](https://gestabiz.com/co/directorio/canchas-sinteticas) dice que los petos y el balón varían: unas canchas los incluyen y otras los alquilan aparte. Mejor nombre: **"Exigir uniforme propio"**.
- **Castigo por no votar, castigo por faltas y reconocimientos de burla.** Entre amigos de confianza dan risa; en un grupo nuevo espantan.
- **Pulgares, Puntaje y Minitorneo.** Ver el punto 4.

### Ajustar, porque hoy obliga a jugar como nosotros
- **Equipos siempre Blanco y Negro.** Con petos suele ser "con peto" y "sin peto". Que el club les ponga nombre y color.
- **14 cupos, 7 p. m. y abrir dos días antes.** Preguntarlo al crear el club, no dejarlo escondido en ajustes.
- **Aviso de instalar la app, con espera, antes de anotarse.** Es un freno justo cuando la persona llega del enlace. Mejor después de anotarse, con la razón: "para avisarte si entras".

## 3. Lo que nos distingue y no hay que perder

- **Está hecha para el mismo grupo cada semana.** [Plei](https://apps.apple.com/us/app/id1225575821), [CeleBreak](https://apps.apple.com/app/id1244710855) y [Footy Addicts](https://apps.apple.com/us/app/footy-addicts-play-football/id980967349) sirven sobre todo para encontrar partido, muchas veces con desconocidos. En Colombia solo encontramos apps de [reservar cancha](https://www.portafolio.co/emprendimiento/la-plataforma-para-encontrar-y-reservar-canchas-deportivas-en-colombia-617649) **(b)**; no prueba que no exista otra.
- **No cobra ni esconde lo básico.** En [Chega+](https://apps.apple.com/BR/app/id1084859198) hay reseñas que llaman abusivo el precio del grupo (cerca de R$100 al mes) y se quejan de que el sorteo pasó a ser pago.
- **La espera funciona sola hasta el final:** si alguien sale, entra otro y ocupa su puesto en el equipo ya armado. No vimos ese último paso descrito en las otras.
- **Invitados sin cuenta**, con cupo propio después de los del grupo.
- **Cancha con titulares, banca y turnos de arco.** Se entiende de una mirada.
- **La memoria del grupo:** foto, marcador, reconocimientos, historial y "con o contra quién".
- **Fondo de la cancha sin mover plata.** Se anota, nadie entrega datos bancarios.
- **Se abre desde un enlace**, sin tienda, y cada club tiene sus colores y su dirección.

## 4. Cómo debería nacer un club nuevo

| Módulo | Hoy nace | Recomendado | Por qué |
|---|---|---|---|
| Invitados | Prendido | **Prendido** | Completar el partido es lo primero que necesita cualquier grupo |
| Votación | Prendida | **Prendida**, solo reconocimientos positivos | Da de qué hablar y varias apps la tienen. Que baste con pocos votos |
| Puntaje | Prendido | **Apagado** | Al principio todos valen igual y la tabla no dice nada; además puede bajar por no anotarse. Ofrecerlo tras unos 5 partidos |
| Pulgares | Prendidos | **Apagados** | Calificar mal a un compañero es delicado, y sin Puntaje no sirven para nada |
| Fondo | Apagado | **Apagado**, pero preguntar al crear el club | Muy útil si alguien maneja la plata; estorbo si cada uno paga en la cancha |
| Uniforme | Apagado | **Apagado** | Las canchas suelen resolverlo con petos |
| Minitorneo | Apagado | **Apagado** | Solo para grupos de tres equipos |

Los clubes que ya existen no deben cambiar: esto es solo para los nuevos.

**Al crear el club, cinco preguntas y listo:** ¿qué día y a qué hora?, ¿en qué cancha?, ¿cuántos juegan?, ¿llevan caja común?, ¿la cancha presta petos? Si responde que no, se sugiere camiseta clara y oscura; no se prende la exigencia de uniforme.

## 5. Lo que NO vale la pena copiar

- **Cobrar dentro de la app, multas o saldo** ([FC Urban](https://intercom.help/fcurban/en/articles/6525436-no-show), [Spond](https://help.spond.com/en/articles/25935-what-are-the-event-settings)). Trae reclamos, devoluciones y responsabilidad. Anotar quién pagó alcanza.
- **Buscar partidos o jugadores desconocidos** ([Plei](https://apps.apple.com/us/app/id1225575821), [Footy Addicts](https://apps.apple.com/us/app/footy-addicts-play-football/id980967349)). Exige mucha gente por ciudad y cuidar la seguridad entre extraños. Es otro negocio.
- **Reservar la cancha.** Habría que convencer cancha por cancha, y ya hay apps en eso.
- **Chat propio** ([CeleBreak](https://apps.apple.com/app/id1244710855)). WhatsApp ya ganó.
- **Cronómetro, comandos de voz, reloj y anotar cada quite en vivo** ([Chega+](https://apps.apple.com/BR/app/id1084859198)). Nadie quiere jugar con el celular en la mano.
- **Liga pública, equipo de la semana y vitrina de talentos** ([Tonsser](https://apps.apple.com/dk/app/tonsser-football-player-app/id963163548) **(b)**). Es para jóvenes que quieren que los fichen.
- **Permisos de padres, archivos y varias categorías** (parte de Spond, TeamSnap y [Stack Team App](https://apps.apple.com/app/id625607532) **(b)**). Es para escuelas, no para amigos.
- **Asados, descuentos y premios por racha.** Distraen de lo único importante: que el partido se complete.

## Límites de esta investigación

No instalamos ninguna app. De Heja, Teamstuff, Timpik y OpenSports hay poca información reciente o confiable, y no encontramos nada en ellas que cambie la lista. Lo de Fubles viene de un artículo de 2015. Antes de hacer los puntos 5, 6, 7 y 9 conviene preguntarle a dos o tres grupos que no sean el nuestro.
