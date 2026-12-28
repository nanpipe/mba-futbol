-- Año nuevo: en MBA, quien está por debajo de 3.0 arranca 2027 en 3.0.
-- Los demás no cambian. El historial de 2026 (rating_events) no se toca.
-- El puntaje de antes queda guardado en activity_log (accion = 'arranque_2027').
--
-- Correrlo UNA vez, antes del primer partido de 2027. Después de ese partido no:
-- le borraría lo perdido a quien haya bajado.

WITH antes AS (
  SELECT p.id, p.club_id, p.username, p.habilidad
  FROM public.profiles p JOIN public.clubs c ON c.id = p.club_id
  WHERE c.slug = 'mba' AND p.habilidad < 3.0
), registro AS (
  INSERT INTO public.activity_log (club_id, username, accion, detalles)
  SELECT club_id, 'sistema', 'arranque_2027', jsonb_object_agg(username, habilidad)
  FROM antes GROUP BY club_id
)
UPDATE public.profiles p SET habilidad = 3.0
FROM antes a WHERE p.id = a.id
RETURNING p.username, a.habilidad AS antes, p.habilidad AS ahora;
