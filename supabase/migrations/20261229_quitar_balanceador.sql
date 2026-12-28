-- Quita el balanceador y lo que nadie usa.
--
-- ORDEN: PRIMERO el código (sin balanceador), DESPUÉS este SQL. Al revés, el
-- cron del código viejo pide partidos.equipos_autogenerados y deja de avisar.
--   staging:    ya se puede.
--   producción: solo cuando el rediseño esté en `main`.
--
-- Se puede correr dos veces sin problema.
-- NO SE PUEDE DESHACER. Si quieres guardar las notas del balanceador, antes:
--   SELECT * FROM public.balancer_feedback;   y   SELECT * FROM public.player_knowledge;
--   (en el resultado, Export → CSV)

BEGIN;

-- Si alguna tarea de pg_cron llama a una de las funciones, no se borra nada.
DO $$
DECLARE tareas text;
BEGIN
  IF to_regclass('cron.job') IS NOT NULL THEN
    EXECUTE $q$SELECT string_agg(jobname, ', ') FROM cron.job
      WHERE command ~ 'inscribir_jugador|cancelar_inscripcion|generar_partidos_proximos|actualizar_inscripciones_abiertas|partidos_pre_apertura'$q$
      INTO tareas;
    IF tareas IS NOT NULL THEN
      RAISE EXCEPTION 'pg_cron todavía usa estas funciones: %. No se cambió nada.', tareas;
    END IF;
  END IF;
END $$;

-- Balanceador
DROP TABLE IF EXISTS public.player_knowledge;
DROP TABLE IF EXISTS public.balancer_feedback;
ALTER TABLE public.partidos DROP COLUMN IF EXISTS equipos_autogenerados;
DELETE FROM public.app_settings WHERE key IN ('usar_balanceador_ia', 'usar_votos_alineacion');

-- Voto de "¿quedaron parejos?" sobre el borrador
DROP TABLE IF EXISTS public.alineacion_votos;

-- Restos: ningún archivo del código los lee ni los escribe
DROP TABLE IF EXISTS public.notif_digest;
DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND p.proname IN ('inscribir_jugador', 'cancelar_inscripcion', 'generar_partidos_proximos',
                        'actualizar_inscripciones_abiertas', 'partidos_pre_apertura')
  LOOP EXECUTE format('DROP FUNCTION %s', f); END LOOP;
END $$;
ALTER TABLE public.partidos DROP COLUMN IF EXISTS notif_pre_apertura_sent;

COMMIT;

-- Esperado: 0 · 0 · 0
SELECT
  (SELECT count(*) FROM pg_tables WHERE schemaname = 'public'
     AND tablename IN ('player_knowledge', 'balancer_feedback', 'notif_digest', 'alineacion_votos')) AS tablas,
  (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'partidos'
     AND column_name IN ('equipos_autogenerados', 'notif_pre_apertura_sent')) AS columnas,
  (SELECT count(*) FROM pg_proc WHERE pronamespace = 'public'::regnamespace
     AND proname IN ('inscribir_jugador', 'cancelar_inscripcion', 'generar_partidos_proximos',
                     'actualizar_inscripciones_abiertas', 'partidos_pre_apertura')) AS funciones;
