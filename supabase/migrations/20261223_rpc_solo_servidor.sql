-- Las funciones de la lista de espera corren con permisos de dueño (SECURITY
-- DEFINER) y Postgres deja ejecutarlas a cualquiera por defecto. Comprobado el
-- 2026-12-23 contra producción: con la llave pública, sin sesión, respondía
-- siguiente_posicion_espera. promover_espera, con el id de un partido, subiría
-- a alguien de la espera saltándose el cupo.
--
-- Solo las llama el servidor (service_role), así que se le quitan al resto.
-- No cambia nada para la app. Se puede correr más de una vez.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS f
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'promover_espera', 'incrementar_posiciones_espera', 'siguiente_posicion_espera',
        'generar_partidos_proximos', 'partidos_pre_apertura',
        'inscribir_jugador', 'cancelar_inscripcion', 'actualizar_inscripciones_abiertas')
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', r.f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', r.f);
  END LOOP;
END $$;

-- Debe devolver cero filas.
SELECT p.proname
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('promover_espera', 'incrementar_posiciones_espera', 'siguiente_posicion_espera',
                    'generar_partidos_proximos', 'partidos_pre_apertura')
  AND has_function_privilege('anon', p.oid, 'EXECUTE');
