-- ════════════════════════════════════════════════════════════════════════════
-- Un perfil por club (multi-club, parte 1 de 2).
--
-- profiles.user_id = la persona (auth.users). profiles.id = esa persona EN UN
-- CLUB. En los perfiles que ya existen son iguales, así que no se mueve ningún
-- dato ni se pierde historia.
--
-- Se corre ANTES de publicar: la app que hoy está en producción sigue andando.
-- La parte 2 (20261227_perfil_por_club_cierre.sql) va DESPUÉS de publicar.
-- Se puede correr más de una vez. Todo o nada: si algo falla no queda a medias.
-- ════════════════════════════════════════════════════════════════════════════

BEGIN;

-- Mejor fallar y reintentar que dejar la app esperando detrás de un candado.
SET LOCAL lock_timeout = '3s';

-- ── profiles.user_id ────────────────────────────────────────────────────────
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS user_id uuid;
UPDATE public.profiles SET user_id = id WHERE user_id IS NULL;
ALTER TABLE public.profiles ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE public.profiles ALTER COLUMN id SET DEFAULT gen_random_uuid();

DO $$
DECLARE r record;
BEGIN
  -- La FK de id → auth.users se busca en el catálogo: el nombre no está garantizado.
  FOR r IN
    SELECT c.conname FROM pg_constraint c
    WHERE c.conrelid = 'public.profiles'::regclass AND c.contype = 'f'
      AND c.confrelid = 'auth.users'::regclass
      AND c.conkey = ARRAY[(SELECT attnum FROM pg_attribute
                            WHERE attrelid = 'public.profiles'::regclass AND attname = 'id')]
  LOOP
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', r.conname);
  END LOOP;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conrelid = 'public.profiles'::regclass AND conname = 'profiles_user_id_fkey') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conrelid = 'public.profiles'::regclass AND conname = 'profiles_user_club_key') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_user_club_key UNIQUE (user_id, club_id);
  END IF;

  -- Correo y usuario ya no son únicos en toda la plataforma.
  FOR r IN
    SELECT i.indexrelid::regclass AS indice, c.conname
    FROM pg_index i
    LEFT JOIN pg_constraint c ON c.conindid = i.indexrelid AND c.conrelid = i.indrelid AND c.contype = 'u'
    WHERE i.indrelid = 'public.profiles'::regclass AND i.indisunique AND NOT i.indisprimary
      AND i.indnkeyatts = 1
      AND pg_get_indexdef(i.indexrelid, 1, true) ~* '\m(email|username)\M'
  LOOP
    IF r.conname IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', r.conname);
    ELSE
      EXECUTE format('DROP INDEX %s', r.indice);
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_index i
    WHERE i.indrelid = 'public.profiles'::regclass AND i.indisunique AND i.indpred IS NULL
      AND i.indnkeyatts = 2
      AND (SELECT array_agg(a.attname::text ORDER BY a.attname) FROM pg_attribute a
           WHERE a.attrelid = i.indrelid AND a.attnum = ANY (i.indkey)) = ARRAY['club_id', 'username']
  ) THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_club_username_key UNIQUE (club_id, username);
  END IF;
END $$;

-- ── Registro ────────────────────────────────────────────────────────────────
-- El club_slug del metadata lo manda el navegador, y aquí eso es inofensivo:
-- el perfil SIEMPRE nace aprobado = false y role 'player', así que lo único que
-- se puede lograr mintiendo es pedir entrada a un club, que un admin decide.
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
    COALESCE(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    NULL,                                                              -- la sella el servidor
    COALESCE(v_club, 'a0000000-0000-0000-0000-000000000001'::uuid),
    'player',
    false
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- El correo es de la persona: si lo cambia, cambia en todos sus perfiles.
CREATE OR REPLACE FUNCTION public.handle_user_email_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles SET email = new.email WHERE user_id = new.id;
  RETURN new;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_user_email_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_email_changed ON auth.users;
CREATE TRIGGER on_auth_user_email_changed
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW
  WHEN (new.email IS NOT NULL AND old.email IS DISTINCT FROM new.email)
  EXECUTE FUNCTION public.handle_user_email_change();

-- ── Funciones para las políticas ────────────────────────────────────────────
-- SECURITY DEFINER para que leer profiles desde una política de profiles no
-- entre en recursión (ver 20260907_fix_profiles_recursion.sql).
CREATE OR REPLACE FUNCTION public.mis_clubes()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT club_id FROM public.profiles
  WHERE user_id = auth.uid() AND (aprobado OR role IN ('admin', 'superadmin'))
$$;

CREATE OR REPLACE FUNCTION public.mis_perfiles()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT id FROM public.profiles WHERE user_id = auth.uid()
$$;

REVOKE ALL ON FUNCTION public.mis_clubes(), public.mis_perfiles() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mis_clubes(), public.mis_perfiles() TO authenticated, service_role;

-- La borra la parte 2.
CREATE OR REPLACE FUNCTION public.mi_club_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT club_id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1
$$;

-- ── Políticas ───────────────────────────────────────────────────────────────
-- Se barren TODAS, no por nombre: por nombre es como sobrevivieron las flojas
-- (ver 20260917_quitar_politicas_public.sql). Solo se recrea la lectura de las
-- ocho tablas que el navegador consulta; todo lo demás pasa por la API.
DO $$
DECLARE
  r record;
  t text;
BEGIN
  FOR r IN SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
  END LOOP;

  FOR r IN
    SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.relname);
  END LOOP;

  FOREACH t IN ARRAY ARRAY['partidos', 'inscripciones', 'invitados', 'equipos',
                           'equipo_jugadores', 'player_badges', 'rating_events']
  LOOP
    -- schema_current.sql no crea todas; en producción están las siete y la
    -- comprobación del final lo confirma.
    CONTINUE WHEN to_regclass('public.' || t) IS NULL;
    EXECUTE format(
      'CREATE POLICY "lectura de mis clubes" ON public.%I FOR SELECT TO authenticated
         USING (club_id IN (SELECT public.mis_clubes()))', t);
  END LOOP;
END $$;

CREATE POLICY "lectura de mis clubes" ON public.profiles FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR club_id IN (SELECT public.mis_clubes()));

-- ── Storage ─────────────────────────────────────────────────────────────────
-- La carpeta del avatar es profiles.id, que ya no siempre es auth.uid().
-- ALTER y solo sobre las que existan: así no se revive un permiso ya quitado.
DO $$
DECLARE
  r record;
  propia constant text :=
    $c$bucket_id = 'avatars' AND (storage.foldername(name))[1] IN (SELECT public.mis_perfiles()::text)$c$;
BEGIN
  FOR r IN
    SELECT policyname, cmd FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname IN ('mbafc_avatars_insert_propio', 'mbafc_avatars_update_propio',
                         'mbafc_avatars_delete_propio')
  LOOP
    EXECUTE format('ALTER POLICY %I ON storage.objects %s', r.policyname,
      CASE r.cmd
        WHEN 'INSERT' THEN format('WITH CHECK (%s)', propia)
        WHEN 'DELETE' THEN format('USING (%s)', propia)
        ELSE format('USING (%s) WITH CHECK (%s)', propia, propia)
      END);
  END LOOP;
END $$;

-- ── Operadores de la plataforma ─────────────────────────────────────────────
-- Quién puede crear clubes. Sin políticas: solo la lee el servidor.
CREATE TABLE IF NOT EXISTS public.plataforma_operadores (
  user_id    uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.plataforma_operadores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plataforma_operadores FROM anon, authenticated;
GRANT ALL ON public.plataforma_operadores TO service_role;

-- futbolmba.com/mba
UPDATE public.clubs SET slug = 'mba'
WHERE id = 'a0000000-0000-0000-0000-000000000001' AND slug <> 'mba';

COMMIT;

-- ── Comprobación ────────────────────────────────────────────────────────────
-- Esperado: sin_user_id 0 · politicas 8 · tablas_sin_rls 0 · slug_mba mba
SELECT
  (SELECT count(*) FROM public.profiles WHERE user_id IS NULL)            AS sin_user_id,
  (SELECT count(*) FROM pg_policies WHERE schemaname = 'public')          AS politicas,
  (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity) AS tablas_sin_rls,
  (SELECT slug FROM public.clubs WHERE id = 'a0000000-0000-0000-0000-000000000001') AS slug_mba;
