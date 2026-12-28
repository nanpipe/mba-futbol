-- SOLO LECTURA. Todas las tablas, cuántas filas tienen y si la app las usa.
SELECT
  c.relname AS tabla,
  (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM public.%I', c.relname), false, true, '')))[1]::text::int AS filas,
  pg_size_pretty(pg_total_relation_size(c.oid)) AS peso,
  CASE
    WHEN c.relname IN ('player_knowledge', 'balancer_feedback', 'notif_digest', 'alineacion_votos') THEN 'se quita (20261229)'
    WHEN c.relname IN ('activity_log', 'app_settings', 'badges_revocados', 'clubs', 'equipo_jugadores',
      'equipos', 'fondo_movimientos', 'inscripciones', 'invitados', 'invitados_guardados', 'notificaciones_pendientes',
      'partidos', 'plataforma_operadores', 'player_badges', 'player_thumbs', 'profiles', 'push_subscriptions',
      'rating_events', 'votos_reconocimiento') THEN 'en uso'
    ELSE '¿QUÉ ES? La app no la conoce'
  END AS estado
FROM pg_class c
WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
ORDER BY 4 DESC, 2 DESC;
