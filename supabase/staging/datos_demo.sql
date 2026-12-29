-- Datos inventados para ver la app con vida. SOLO STAGING (se niega si hay más de
-- 10 jugadores reales). Necesita 20270104. Se puede repetir: borra lo de antes y
-- lo vuelve a crear con fechas de hoy. Para quitarlo: datos_demo_borrar.sql.
--
-- 20 jugadores sin clave (nadie puede entrar con ellos, y a @demo.invalid no sale
-- ningún correo) y 9 partidos en 'Cancha demo'. Los que ya estaban aprobados en el
-- club salen como si hubieran jugado, para que su perfil también tenga algo.

BEGIN;
DO $$
DECLARE
  v_club    uuid := (SELECT id FROM public.clubs WHERE slug = 'mba');
  v_hoy     date := (now() AT TIME ZONE 'America/Bogota')::date;
  v_dias    text[] := '{domingo,lunes,martes,miércoles,jueves,viernes,sábado}';
  v_nombres text[] := '{chucho9,tomate7,elprofe10,nevera4,pulga11,tanque18,cachaco5,ratón8,monito21,flaco6,canoso2,turbina17,guante1,zurdo3,melena14,bisonte22,pibe19,relojero16,tractor13,suplente}';
  v_j       uuid[];      -- jugadores: primero hasta 2 reales, después los inventados
  v_reales  int;
  v_id      uuid;
  v_equipo  uuid[];
  v_fecha   date;
  v_n       int;
  v_mio     uuid[];
  m record; r record; i int; k int;
BEGIN
  IF v_club IS NULL THEN RAISE EXCEPTION 'No existe el club mba.'; END IF;
  IF (SELECT count(*) FROM public.profiles WHERE club_id = (SELECT id FROM public.clubs WHERE slug = 'mba') AND aprobado AND email NOT LIKE '%@demo.invalid') > 10 THEN
    RAISE EXCEPTION 'Esta base tiene jugadores reales: parece producción. No se cambió nada.';
  END IF;
  -- Al borrar un partido sus reconocimientos quedan sueltos en el perfil: van primero.
  DELETE FROM public.player_badges WHERE partido_id IN (SELECT id FROM public.partidos WHERE lugar = 'Cancha demo');
  DELETE FROM public.partidos WHERE lugar = 'Cancha demo';
  DELETE FROM auth.users WHERE email LIKE '%@demo.invalid';

  -- ── Jugadores ────────────────────────────────────────────────────────────
  FOR i IN 1..array_length(v_nombres, 1) LOOP
    v_id := gen_random_uuid();
    -- El perfil lo crea el trigger de registro.
    INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
      raw_app_meta_data, raw_user_meta_data, confirmation_token, recovery_token, email_change, email_change_token_new)
    VALUES (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo' || i || '@demo.invalid', '', now(), now(), now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('username', translate(v_nombres[i], 'áéíóú', 'aeiou')), '', '', '', '');
    UPDATE public.profiles SET
      club_id = v_club, aprobado = i < 20, uniform = i % 5 <> 0,       -- el 20 queda pendiente de aprobar
      numero = CASE WHEN i % 7 = 0 THEN NULL ELSE substring(v_nombres[i] from '\d+')::smallint END,
      posicion = (ARRAY['defensa','medio','delantero','portero'])[CASE WHEN i IN (2, 13) THEN 4 ELSE i % 3 + 1 END],
      posiciones = ARRAY[(ARRAY['defensa','medio','delantero','portero'])[CASE WHEN i IN (2, 13) THEN 4 ELSE i % 3 + 1 END]],
      habilidad = 2.5 + ((i * 7) % 20 - 9) * 0.04,
      created_at = now() - interval '200 days'
    WHERE id = v_id;
  END LOOP;

  SELECT array_agg(id ORDER BY demo, orden) INTO v_j FROM (
    (SELECT id, 0 AS demo, created_at::text AS orden FROM public.profiles
      WHERE club_id = v_club AND aprobado AND NOT baneado AND email NOT LIKE '%@demo.invalid' ORDER BY created_at LIMIT 2)
    UNION ALL
    SELECT id, 1, lpad(substring(email from '\d+'), 3, '0') FROM public.profiles
      WHERE club_id = v_club AND aprobado AND email LIKE '%@demo.invalid') x;
  SELECT count(*) INTO v_reales FROM public.profiles WHERE id = ANY(v_j) AND email NOT LIKE '%@demo.invalid';

  -- ── Partidos ─────────────────────────────────────────────────────────────
  -- goles: [puesto, goles, pases]. Puestos impares juegan en el equipo A; pares, en el B.
  FOR m IN SELECT * FROM (VALUES
    (1, -21, 'normal',     '{blanco,negro}'::text[],                5, 3, NULL::int[],     '[[1,1,1],[3,3,0],[5,1,2],[2,2,0],[4,1,1],[6,0,1]]'::jsonb,            '{mvp,3,portero,6,desaparecido,9}'::text[], 'cerrado'),
    (2, -17, 'normal',     '{rojo,azul}',                           4, 4, NULL,            '[[3,2,0],[5,1,2],[7,1,0],[2,2,1],[8,1,2],[10,1,0]]',                  '{mvp,2,defensa,7}',                        'cerrado'),
    (3, -14, 'normal',     '{blanco,negro}',                        2, 6, NULL,            '[[1,1,0],[9,1,0],[2,1,2],[4,3,1],[6,2,1]]',                           '{mvp,4,tecnico,6,discutidor,1}',           'cerrado'),
    (4, -10, 'minitorneo', '{blanco,negro,verde,naranja}',          NULL, NULL, '{4,7,7,1}', '[]',                                                                '{mvp,2,portero,7}',                        'cerrado'),
    (5, -7,  'normal',     '{amarillo,morado}',                     3, 2, NULL,            '[[5,2,0],[1,1,1],[11,0,1],[8,1,0],[12,1,1]]',                         '{mvp,5,defensa,3,aizaga,14}',              'cerrado'),
    (6, -2,  'normal',     '{blanco,negro}',                        4, 3, NULL,            '[[3,1,2],[7,2,0],[13,1,0],[2,3,0],[6,0,1]]',                          '{}',                                       'votando'),
    (7, -1,  'normal',     '{blanco,negro}',                        NULL, NULL, NULL,      '[]',                                                                  '{}',                                       'por_cerrar'),
    (8, 2,   'normal',     '{rojo,verde}',                          NULL, NULL, NULL,      '[]',                                                                  '{}',                                       'proximo'),
    (9, 6,   'minitorneo', '{blanco,negro,azul,amarillo}',          NULL, NULL, NULL,      '[]',                                                                  '{}',                                       'proximo')
  ) AS t(n, dia, tipo, colores, a, b, puntos, goles, badges, estado) LOOP
    v_n := array_length(m.colores, 1);
    -- Un club no puede tener dos partidos el mismo día: se corre hasta uno libre.
    v_fecha := v_hoy + m.dia;
    WHILE EXISTS (SELECT 1 FROM public.partidos WHERE club_id = v_club AND fecha = v_fecha) LOOP
      v_fecha := v_fecha + CASE WHEN m.dia < 0 THEN -1 ELSE 1 END;
    END LOOP;
    v_id := gen_random_uuid();
    INSERT INTO public.partidos (id, club_id, fecha, dia_semana, hora, hora_apertura, dias_antes_apertura, cupos_total, lugar, tipo, colores,
      goles_a, goles_b, puntos, resultado, jugado, cierre_procesado, goles_listos, equipos_confirmados, evaluaciones_abiertas,
      evaluaciones_ya_abiertas, votacion_desde, camiseta_propia,
      notif_apertura_sent, notif_recordatorio_sent, notif_dia_antes_sent, notif_votar_sent)
    VALUES (v_id, v_club, v_fecha, v_dias[extract(dow FROM v_fecha)::int + 1], '19:00', '00:01', 7,
      CASE WHEN m.tipo = 'minitorneo' THEN v_n * 5 ELSE 14 END, 'Cancha demo', m.tipo, m.colores,
      m.a, m.b, m.puntos, COALESCE(m.a || '-' || m.b, array_to_string(m.puntos, '-')),
      CASE WHEN m.estado IN ('cerrado', 'votando') THEN true END, m.estado IN ('cerrado', 'votando'),
      m.a IS NOT NULL, m.estado <> 'proximo', m.estado = 'votando', m.estado IN ('cerrado', 'votando'),
      CASE WHEN m.estado = 'votando' THEN now() END, m.n = 8, true, true, true, true);

    -- Los reales van siempre; los inventados rotan de partido a partido. `v_mio` es quién ocupa cada puesto.
    SELECT array_agg(id ORDER BY pos) INTO v_mio FROM (
      SELECT v_j[g] AS id, CASE WHEN g <= v_reales THEN g ELSE v_reales + 1 + (g * 5 + m.n * 3) % (array_length(v_j, 1) - v_reales) END AS pos
      FROM generate_series(1, array_length(v_j, 1)) g) x;

    k := CASE WHEN m.n = 9 THEN 9 WHEN m.tipo = 'minitorneo' THEN array_length(v_mio, 1) ELSE 14 END;
    k := least(k, array_length(v_mio, 1));
    -- El 8 va lleno con dos en espera; los reales quedan por fuera para poder inscribirse.
    INSERT INTO public.inscripciones (club_id, partido_id, player_id, estado, posicion_espera, created_at)
    SELECT v_club, v_id, v_mio[g],
           CASE WHEN m.n = 8 AND g - v_reales > 12 THEN 'espera' ELSE 'confirmado' END,
           CASE WHEN m.n = 8 AND g - v_reales > 12 THEN g - v_reales - 12 END, now() - interval '1 day' + g * interval '1 minute'
    FROM generate_series(CASE WHEN m.estado = 'proximo' THEN v_reales + 1 ELSE 1 END,
                         least(CASE WHEN m.n = 8 THEN v_reales + 14 WHEN m.n = 9 THEN v_reales + 9 ELSE k END, array_length(v_mio, 1))) g;
    IF m.n = 8 THEN
      INSERT INTO public.invitados (club_id, partido_id, player_id, nombre, estado, notif_confirmado_sent) VALUES
        (v_club, v_id, v_mio[v_reales + 1], 'Primo de prueba', 'confirmado', true),
        (v_club, v_id, v_mio[v_reales + 2], 'Vecino de prueba', 'confirmado', true);
    END IF;
    CONTINUE WHEN m.estado = 'proximo';

    -- Equipos A, B, C…: el puesto g juega en el equipo ((g-1) mod n) + 1.
    v_equipo := '{}';
    FOR i IN 1..v_n LOOP
      INSERT INTO public.equipos (club_id, partido_id, nombre, color, confirmado, formacion, alineacion)
      VALUES (v_club, v_id, substr('ABCDEF', i, 1), m.colores[i], true, CASE WHEN m.tipo = 'normal' THEN '3-2-1' END,
        (SELECT array_agg(v_mio[g] ORDER BY g) FROM generate_series(i, k, v_n) g))
      RETURNING v_equipo || id INTO v_equipo;
      INSERT INTO public.equipo_jugadores (club_id, equipo_id, player_id) SELECT v_club, v_equipo[i], v_mio[g] FROM generate_series(i, k, v_n) g;
    END LOOP;
    CONTINUE WHEN m.estado = 'por_cerrar';

    INSERT INTO public.goles (club_id, partido_id, player_id, goles, asistencias)
    SELECT v_club, v_id, v_mio[(x->>0)::int], (x->>1)::int, (x->>2)::int FROM jsonb_array_elements(m.goles) x;
    CONTINUE WHEN m.estado = 'votando';

    -- Goleador y Asistidor salen de la cuenta (empatados, los dos); el resto, de la lista.
    INSERT INTO public.player_badges (club_id, partido_id, player_id, badge_id, badge_emoji, badge_nombre, votos)
    SELECT v_club, v_id, player_id, 'goleador', '⚽', 'Goleador', NULL::int FROM public.goles
      WHERE partido_id = v_id AND goles = (SELECT max(goles) FROM public.goles WHERE partido_id = v_id)
    UNION ALL
    SELECT v_club, v_id, player_id, 'asistidor', '👟', 'Mejor Asistidor', NULL::int FROM public.goles
      WHERE partido_id = v_id AND asistencias = (SELECT max(asistencias) FROM public.goles WHERE partido_id = v_id)
    UNION ALL
    SELECT v_club, v_id, v_mio[m.badges[g + 1]::int], b.id, b.emoji, b.nombre, 5 + g % 4
      FROM generate_series(1, COALESCE(array_length(m.badges, 1), 0), 2) g
      JOIN (VALUES ('mvp','🏆','MVP del Partido'), ('defensa','🛡️','Mejor Defensa'), ('portero','🧤','Mejor Portero'), ('tecnico','🎯','El Técnico'),
                   ('desaparecido','💤','Desaparecido'), ('aizaga','🥅','Aizaga del Partido'), ('discutidor','🗣️','Más Discutidor')) b(id, emoji, nombre)
        ON b.id = m.badges[g];

    FOR r IN
      SELECT g, v_mio[g] AS id,
        CASE WHEN m.tipo = 'normal' THEN CASE WHEN m.a = m.b THEN 0 WHEN (m.a > m.b) = (g % 2 = 1) THEN 1 ELSE -1 END
             ELSE CASE WHEN m.puntos[(g - 1) % v_n + 1] < (SELECT max(p) FROM unnest(m.puntos) p) THEN -1
                       WHEN (SELECT count(*) FROM unnest(m.puntos) p WHERE p = (SELECT max(q) FROM unnest(m.puntos) q)) > 1 THEN 0 ELSE 1 END END AS res,
        (SELECT count(*) FROM public.player_badges b WHERE b.partido_id = v_id AND b.player_id = v_mio[g] AND badge_id NOT IN ('desaparecido','aizaga','discutidor'))::int AS pos,
        (SELECT count(*) FROM public.player_badges b WHERE b.partido_id = v_id AND b.player_id = v_mio[g] AND badge_id IN ('desaparecido','aizaga','discutidor'))::int AS neg
      FROM generate_series(1, k) g LOOP
      INSERT INTO public.rating_events (club_id, partido_id, player_id, delta, motivos, rating_after)
      SELECT v_club, v_id, r.id, (r.res + r.pos - r.neg) * 0.02,
        jsonb_build_array('jugó', (ARRAY['perdió','empató','ganó'])[r.res + 2])
          || CASE WHEN r.pos > 0 THEN jsonb_build_array('reconocimiento+ ×' || r.pos) ELSE '[]' END
          || CASE WHEN r.neg > 0 THEN jsonb_build_array('reconocimiento- ×' || r.neg) ELSE '[]' END,
        habilidad FROM public.profiles WHERE id = r.id;
    END LOOP;
  END LOOP;

  -- El puntaje tras cada partido, contado hacia atrás desde el de hoy.
  UPDATE public.rating_events e SET rating_after = x.queda FROM (
    SELECT e2.id, pr.habilidad - COALESCE(sum(e2.delta) OVER (PARTITION BY e2.player_id ORDER BY p.fecha DESC ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) AS queda
    FROM public.rating_events e2 JOIN public.partidos p ON p.id = e2.partido_id JOIN public.profiles pr ON pr.id = e2.player_id
    WHERE p.lugar = 'Cancha demo') x WHERE x.id = e.id;
END $$;
COMMIT;

-- Esperado: 20 · 9
SELECT (SELECT count(*) FROM public.profiles WHERE email LIKE '%@demo.invalid') AS jugadores,
       (SELECT count(*) FROM public.partidos WHERE lugar = 'Cancha demo')       AS partidos;
