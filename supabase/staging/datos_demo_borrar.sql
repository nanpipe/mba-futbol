-- Quita todo lo que creó datos_demo.sql: jugadores @demo.invalid y partidos en 'Cancha demo'.
-- Solo staging. No toca a nadie más.
BEGIN;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.profiles WHERE club_id = (SELECT id FROM public.clubs WHERE slug = 'mba') AND aprobado AND email NOT LIKE '%@demo.invalid') > 10 THEN
    RAISE EXCEPTION 'Esta base tiene jugadores reales: parece producción. No se cambió nada.';
  END IF;
END $$;
-- Al borrar un partido sus reconocimientos quedan sueltos en el perfil: van primero.
DELETE FROM public.player_badges WHERE partido_id IN (SELECT id FROM public.partidos WHERE lugar = 'Cancha demo');
DELETE FROM public.partidos WHERE lugar = 'Cancha demo';
DELETE FROM auth.users      WHERE email LIKE '%@demo.invalid';
COMMIT;

-- Esperado: 0 · 0
SELECT (SELECT count(*) FROM public.profiles WHERE email LIKE '%@demo.invalid') AS jugadores,
       (SELECT count(*) FROM public.partidos WHERE lugar = 'Cancha demo')       AS partidos;
