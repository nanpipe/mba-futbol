-- Lista de espera sin números repetidos y renumerada en una sola sentencia.
-- docs/auditoria-performance.md, puntos 1 y 4.
--
-- 1. inscribir_en_espera: antes el servidor pedía `MAX(posicion_espera) + 1` y
--    después insertaba, en dos viajes. Dos que llegaban a la vez recibían el
--    mismo número (en la prueba de carga, 35 a 41 repetidos de 86). Ahora se
--    toma un candado por partido y se asigna e inserta en la misma transacción.
-- 2. renumerar_espera: antes un UPDATE por persona (86 en espera = 86 viajes a
--    Supabase). Ahora uno solo, en orden de llegada para los empatados.
--
-- El código funciona sin esta migración (usa el camino de antes); con ella,
-- usa estas funciones. Se puede correr en cualquier momento. Idempotente.

BEGIN;

CREATE OR REPLACE FUNCTION public.inscribir_en_espera(p_club_id uuid, p_partido_id uuid, p_player_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pos integer;
BEGIN
  -- Un candado por partido, hasta el final de la transacción: el siguiente
  -- que llegue espera y ya ve la fila de este.
  PERFORM pg_advisory_xact_lock(hashtextextended('espera:' || p_partido_id::text, 0));
  SELECT COALESCE(MAX(posicion_espera), 0) + 1 INTO v_pos
  FROM public.inscripciones
  WHERE partido_id = p_partido_id AND estado = 'espera';
  INSERT INTO public.inscripciones (club_id, partido_id, player_id, estado, posicion_espera)
  VALUES (p_club_id, p_partido_id, p_player_id, 'espera', v_pos);
  RETURN v_pos;
END;
$$;

CREATE OR REPLACE FUNCTION public.renumerar_espera(p_partido_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('espera:' || p_partido_id::text, 0));
  UPDATE public.inscripciones i
  SET posicion_espera = o.n
  FROM (
    SELECT id, row_number() OVER (ORDER BY posicion_espera NULLS LAST, created_at, id)::integer AS n
    FROM public.inscripciones
    WHERE partido_id = p_partido_id AND estado = 'espera'
  ) o
  WHERE i.id = o.id AND i.posicion_espera IS DISTINCT FROM o.n;
END;
$$;

-- Solo las llama el servidor (service_role).
REVOKE EXECUTE ON FUNCTION public.inscribir_en_espera(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.renumerar_espera(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.inscribir_en_espera(uuid, uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.renumerar_espera(uuid) TO service_role;

COMMIT;

-- Esperado: 2 filas, las dos con seguridad definer y sin permiso para authenticated.
SELECT p.proname, p.prosecdef AS definer,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_puede
FROM pg_proc p
WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('inscribir_en_espera', 'renumerar_espera');
