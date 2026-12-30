-- ════════════════════════════════════════════════════════════════════════════
-- Recorte de permisos: el navegador solo lee lo que alguna pantalla muestra.
--
-- ORDEN: da igual antes o después del código; ninguna pantalla pide lo que se
-- quita. Se puede correr dos veces.
-- OJO: no volver a correr 20261227 después de este: reabriría las columnas.
--
-- Desde aquí, una tabla, columna o función nueva que el navegador deba usar
-- necesita su GRANT explícito.
-- ════════════════════════════════════════════════════════════════════════════

BEGIN;

SET LOCAL lock_timeout = '3s';

-- ── Escrituras: todas pasan por el servidor ─────────────────────────────────
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE SELECT ON ALL TABLES IN SCHEMA public FROM anon;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['votos_reconocimiento', 'player_thumbs', 'push_subscriptions', 'app_settings',
    'activity_log', 'fondo_movimientos', 'invitados_guardados', 'badges_revocados',
    'notificaciones_pendientes', 'plataforma_operadores', 'clubs'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    END IF;
  END LOOP;
END $$;

-- ── Columnas ────────────────────────────────────────────────────────────────
REVOKE SELECT ON public.profiles FROM anon, authenticated;
GRANT SELECT (id, club_id, username, avatar_url, role, aprobado, baneado, created_at,
              posicion, posiciones, habilidad, ausente_desde, ausente_hasta)
  ON public.profiles TO authenticated;
-- Si 20270104 ya corrió, el REVOKE de arriba también le quitó su permiso a `numero`.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'numero') THEN
    GRANT SELECT (numero) ON public.profiles TO authenticated;
  END IF;
END $$;

REVOKE SELECT ON public.invitados FROM anon, authenticated;
GRANT SELECT (id, club_id, partido_id, player_id, nombre, estado, posicion_espera, created_at)
  ON public.invitados TO authenticated;

-- ── Lo que se cree de ahora en adelante nace cerrado ────────────────────────
ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;

DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace AND prosecdef AND proconfig IS NULL
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public', f);
  END LOOP;
END $$;

-- ── Fotos: tamaño, tipo, nombre y listado ───────────────────────────────────
UPDATE storage.buckets SET file_size_limit = 524288,
  allowed_mime_types = ARRAY['image/webp', 'image/png'] WHERE id = 'avatars';
UPDATE storage.buckets SET file_size_limit = 3145728,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'] WHERE id = 'match-photos';

DROP POLICY IF EXISTS "mbafc_fotos_list_autenticados" ON storage.objects;
DROP POLICY IF EXISTS "mbafc_avatars_list_autenticados" ON storage.objects;
DROP POLICY IF EXISTS "mbafc_avatars_list_propio" ON storage.objects;
-- Reemplazar la foto propia necesita poder leerla.
CREATE POLICY "mbafc_avatars_list_propio" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND name IN (SELECT p::text || '/avatar.png' FROM public.mis_perfiles() p));

DO $$
DECLARE
  r record;
  propia constant text :=
    $c$bucket_id = 'avatars' AND name IN (SELECT p::text || '/avatar.png' FROM public.mis_perfiles() p)$c$;
BEGIN
  FOR r IN
    SELECT policyname, cmd FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname IN ('mbafc_avatars_insert_propio', 'mbafc_avatars_update_propio')
  LOOP
    EXECUTE format('ALTER POLICY %I ON storage.objects %s', r.policyname,
      CASE r.cmd WHEN 'INSERT' THEN format('WITH CHECK (%s)', propia)
                 ELSE format('USING (%s) WITH CHECK (%s)', propia, propia) END);
  END LOOP;
END $$;

-- ── Registro: el nombre de usuario se limpia aquí, no solo en la pantalla ───
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_club uuid;
BEGIN
  SELECT c.id INTO v_club FROM public.clubs c
  WHERE c.slug = new.raw_user_meta_data->>'club_slug';

  INSERT INTO public.profiles (id, user_id, email, username, ip_registro, club_id, role, aprobado)
  VALUES (
    new.id,
    new.id,
    new.email,
    COALESCE(
      substring(regexp_replace(lower(COALESCE(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1))),
                               '[^a-z0-9_]', '', 'g') from '^.{3,30}'),
      'jugador_' || left(new.id::text, 8)),
    NULL,                                                              -- la sella el servidor
    COALESCE(v_club, 'a0000000-0000-0000-0000-000000000001'::uuid),
    'player',
    false
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN new;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

COMMIT;

-- Esperado: false · false · true · 0 · 2
SELECT
  has_column_privilege('authenticated', 'public.profiles', 'razon_ban', 'SELECT') AS lee_motivo,
  has_column_privilege('authenticated', 'public.invitados', 'email', 'SELECT')    AS lee_correo_invitado,
  has_column_privilege('authenticated', 'public.profiles', 'username', 'SELECT')  AS lee_username,
  (SELECT count(*) FROM information_schema.role_table_grants
     WHERE table_schema = 'public' AND grantee IN ('anon', 'authenticated') AND privilege_type <> 'SELECT') AS escrituras,
  (SELECT count(*) FROM storage.buckets
     WHERE id IN ('avatars', 'match-photos') AND file_size_limit IS NOT NULL)     AS buckets_con_tope;
