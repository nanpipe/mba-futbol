-- ════════════════════════════════════════════════════════════════════════════
-- Un perfil por club (multi-club, parte 2 de 2): cierre.
--
-- Se corre DESPUÉS de publicar la app nueva: quita lo que solo usaba la vieja
-- (mi_club_id) y deja de entregar al navegador el correo y la IP de registro de
-- los compañeros. Se puede correr más de una vez.
--
-- OJO: desde aquí, una columna nueva en profiles que el navegador deba leer
-- necesita su GRANT SELECT (columna) ... TO authenticated.
-- ════════════════════════════════════════════════════════════════════════════

BEGIN;

SET LOCAL lock_timeout = '3s';

DROP FUNCTION IF EXISTS public.mi_club_id();

DO $$
DECLARE cols text;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position) INTO cols
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'profiles'
    AND column_name NOT IN ('email', 'ip_registro');

  REVOKE SELECT ON public.profiles FROM authenticated, anon;
  EXECUTE format('GRANT SELECT (%s) ON public.profiles TO authenticated', cols);
END $$;

COMMIT;

-- Esperado: false · false · true · true
SELECT
  has_column_privilege('authenticated', 'public.profiles', 'email', 'SELECT')       AS lee_email,
  has_column_privilege('authenticated', 'public.profiles', 'ip_registro', 'SELECT') AS lee_ip,
  has_column_privilege('authenticated', 'public.profiles', 'username', 'SELECT')    AS lee_username,
  to_regprocedure('public.mi_club_id()') IS NULL                                   AS sin_mi_club_id;
