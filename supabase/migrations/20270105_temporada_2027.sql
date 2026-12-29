-- Temporada 2027: todos arrancan en 2.5 y faltar o no votar deja de restar.
-- Reemplaza a 20270101_arranque_en_3.sql.
--
-- Lo de 2026 queda como está: partidos, reconocimientos y movimientos no se
-- tocan, y desde aquí corregir un partido de 2026 ya no mueve el puntaje nuevo.
-- El puntaje con que cada uno cerró queda en activity_log ('cierre_temporada_2026').
--
-- CUÁNDO: después del último partido de 2026 y antes del primero de 2027, con el
-- código nuevo ya publicado. Se niega a correr dos veces o con 2027 empezado.

BEGIN;
SET LOCAL lock_timeout = '3s';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.app_settings WHERE key = 'temporada_desde') THEN
    RAISE EXCEPTION 'La temporada 2027 ya arrancó. No se cambió nada.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.rating_events e JOIN public.partidos p ON p.id = e.partido_id WHERE p.fecha >= '2027-01-01') THEN
    RAISE EXCEPTION 'Ya hay partidos de 2027 con puntaje. No se cambió nada.';
  END IF;
END $$;

INSERT INTO public.activity_log (club_id, username, accion, detalles)
SELECT club_id, 'sistema', 'cierre_temporada_2026', jsonb_object_agg(username, habilidad)
FROM public.profiles GROUP BY club_id;

UPDATE public.profiles SET habilidad = 2.5;
ALTER TABLE public.profiles ALTER COLUMN habilidad SET DEFAULT 2.5;

INSERT INTO public.app_settings (club_id, key, value)
SELECT c.id, s.key, s.value
FROM public.clubs c CROSS JOIN (VALUES
  ('temporada_desde',       '"2027-01-01"'::jsonb),
  ('usar_faltas',           'false'::jsonb),
  ('reco_castigo_no_votar', 'false'::jsonb)) AS s(key, value)
ON CONFLICT (club_id, key) DO UPDATE SET value = EXCLUDED.value;

COMMIT;

-- Esperado: 2.5 · 2.5
SELECT min(habilidad) AS minimo, max(habilidad) AS maximo FROM public.profiles;
