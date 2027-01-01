-- STAGING: base completa para un proyecto NUEVO y VACÍO de Supabase.
-- NO correr en producción (se detiene sola si ya hay perfiles).
-- Sale de schema_current.sql + migraciones hasta 2026-12-23 + los detalles que
-- producción tenía y el repo no. Sin datos de jugadores y sin crons.
-- De aquí en adelante, cada migración nueva se corre primero en staging.
DO $$
DECLARE n bigint;
BEGIN
  IF to_regclass('public.profiles') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.profiles' INTO n;
    IF n > 0 THEN RAISE EXCEPTION 'Esta base ya tiene % perfiles: NO es una base nueva. No se tocó nada.', n; END IF;
  END IF;
END $$;

INSERT INTO storage.buckets (id, name, public) VALUES
  ('avatars', 'avatars', true), ('match-photos', 'match-photos', true)
ON CONFLICT (id) DO NOTHING;

-- ═══════════════════════════════════════════════════════════════════════════
-- schema_current.sql — MBA Fútbol Club (Supabase)
-- Canonical single-file schema. Generated 2026-05-27.
--
-- This file merges ALL migrations up to and including:
--   00000000_baseline_schema.sql
--   20260507_balancer_knowledge.sql
--   20260507_equipos_rotacion.sql
--   20260508_evaluaciones_carta.sql
--   20260508_invitados_equipo_portero_fijo.sql
--   20260509_partidos_goles.sql
--   20260513_app_settings.sql
--   20260513_app_settings_email.sql
--   20260514_inscripciones_added_by.sql
--   20260514_minitorneo.sql
--   20260514_superadmin_role.sql
--   20260525_multi_tenant_phase1.sql
--   20260525_club_signup_trigger.sql
--   20260526_player_badges_unique_constraint.sql
--
-- ALTER ADD COLUMN statements have been folded into their CREATE TABLE.
-- FK dependencies are resolved top-to-bottom:
--   clubs → profiles → partidos → inscripciones → invitados
--       → equipos → equipo_jugadores
--       → push_subscriptions
--       → player_knowledge → balancer_feedback
--       → votos_reconocimiento → player_badges
--       → evaluaciones_carta
--       → activity_log → notificaciones_pendientes
--       → app_settings
--
-- Use CREATE TABLE IF NOT EXISTS — safe to run on a fresh project.
-- DO NOT run on a live production DB without verifying idempotency.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Extensions ───────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 1: clubs
-- Root tenant table. Every other table references this via club_id.
-- ══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.clubs (
  id                          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre                      text        NOT NULL,
  slug                        text        NOT NULL UNIQUE,       -- used as subdomain
  timezone                    text        NOT NULL DEFAULT 'America/Bogota',
  plan                        text        NOT NULL DEFAULT 'basico'
                                          CHECK (plan IN ('gratis', 'basico', 'pro')),
  subscription_status         text        NOT NULL DEFAULT 'active'
                                          CHECK (subscription_status IN ('trialing', 'active', 'past_due', 'canceled')),
  stripe_customer_id          text,
  stripe_subscription_id      text,
  ciudad                      text,
  logo_url                    text,
  color_primary               text        DEFAULT '#22c55e',
  dias_juego                  text[]      DEFAULT '{}',
  hora_default                time        DEFAULT '19:00:00',
  hora_apertura_default       time        DEFAULT '10:00:00',
  dias_antes_apertura_default integer     DEFAULT 2,
  created_at                  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.clubs ENABLE ROW LEVEL SECURITY;

-- Seed: MBA FC as first tenant (fixed UUID for backward compatibility)
INSERT INTO public.clubs (
  id, nombre, slug, timezone, plan, subscription_status,
  ciudad, dias_juego, hora_default, hora_apertura_default, dias_antes_apertura_default
) VALUES (
  'a0000000-0000-0000-0000-000000000001',
  'MBA Fútbol Club',
  'mbafc',
  'America/Bogota',
  'pro',
  'active',
  'Bogotá',
  ARRAY['martes', 'viernes'],
  '19:00:00',
  '10:00:00',
  2
) ON CONFLICT (id) DO NOTHING;


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 2: profiles
-- Extends auth.users. Created automatically via trigger on signup.
-- ══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.profiles (
  id               uuid         PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
  club_id          uuid         NOT NULL REFERENCES public.clubs(id),
  username         text         NOT NULL,
  email            text         NOT NULL,
  ip_registro      text,
  role             text         NOT NULL DEFAULT 'player'
                                CHECK (role IN ('player', 'admin', 'superadmin')),
  baneado          boolean      NOT NULL DEFAULT false,
  aprobado         boolean      NOT NULL DEFAULT false,
  uniform          boolean      NOT NULL DEFAULT false,
  fecha_ban        timestamptz,
  fecha_liberacion text,
  razon_ban        text,
  avatar_url       text,
  posicion         text,
  habilidad        numeric      NOT NULL DEFAULT 3.0,
  created_at       timestamptz  NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_profiles_club ON public.profiles(club_id);


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 3: partidos
-- ══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.partidos (
  id                      uuid        PRIMARY KEY DEFAULT uuid_generate_v4(),
  club_id                 uuid        NOT NULL REFERENCES public.clubs(id),
  fecha                   date        NOT NULL,
  dia_semana              text        NOT NULL,
  hora                    time        NOT NULL DEFAULT '19:00:00',
  cupos_total             integer     NOT NULL DEFAULT 14,
  inscripcion_abierta     boolean     NOT NULL DEFAULT false,
  hora_apertura           time        NOT NULL DEFAULT '10:00:00',
  dias_antes_apertura     integer     NOT NULL DEFAULT 2,
  notif_apertura_sent     boolean     NOT NULL DEFAULT false,
  notif_recordatorio_sent boolean     NOT NULL DEFAULT false,
  resultado               text,
  goles_a                 integer,
  goles_b                 integer,
  evaluaciones_abiertas   boolean     NOT NULL DEFAULT false,
  equipos_confirmados     boolean     NOT NULL DEFAULT false,
  tipo                    text        NOT NULL DEFAULT 'normal'
                                      CHECK (tipo IN ('normal', 'minitorneo')),
  puntos_blanco           integer,
  puntos_negro            integer,
  puntos_morado           integer,
  foto_url                text,
  created_at              timestamptz NOT NULL DEFAULT now(),
  UNIQUE (club_id, fecha)
);

ALTER TABLE public.partidos ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_partidos_club ON public.partidos(club_id);


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 4: inscripciones
-- ══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.inscripciones (
  id              uuid        PRIMARY KEY DEFAULT uuid_generate_v4(),
  club_id         uuid        NOT NULL REFERENCES public.clubs(id),
  partido_id      uuid        NOT NULL REFERENCES public.partidos ON DELETE CASCADE,
  player_id       uuid        NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
  added_by        uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  estado          text        NOT NULL DEFAULT 'confirmado'
                              CHECK (estado IN ('confirmado', 'espera', 'cancelado')),
  posicion_espera integer,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (partido_id, player_id)
);

ALTER TABLE public.inscripciones ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_inscripciones_club ON public.inscripciones(club_id);


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 5: invitados
-- ══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.invitados (
  id              uuid        PRIMARY KEY DEFAULT uuid_generate_v4(),
  club_id         uuid        NOT NULL REFERENCES public.clubs(id),
  partido_id      uuid        NOT NULL REFERENCES public.partidos ON DELETE CASCADE,
  player_id       uuid        NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
  nombre          varchar     NOT NULL,
  estado          text        NOT NULL DEFAULT 'espera'
                              CHECK (estado IN ('espera', 'confirmado')),
  posicion_espera integer,
  equipo_id       uuid,       -- FK to equipos added after that table; nullable
  created_at      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.invitados ENABLE ROW LEVEL SECURITY;


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 6: equipos
-- ══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.equipos (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id          uuid        NOT NULL REFERENCES public.clubs(id),
  partido_id       uuid        NOT NULL REFERENCES public.partidos ON DELETE CASCADE,
  nombre           text        NOT NULL,
  confirmado       boolean     NOT NULL DEFAULT false,
  color            text,
  portero_fijo     boolean     DEFAULT false,
  portero_fijo_id  text,
  rotacion_banca   text[]      DEFAULT '{}',
  rotacion_portero text[]      DEFAULT '{}',
  created_at       timestamptz DEFAULT now()
);

ALTER TABLE public.equipos ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_equipos_club ON public.equipos(club_id);

-- Back-fill FK on invitados now that equipos exists
ALTER TABLE public.invitados
  DROP CONSTRAINT IF EXISTS invitados_equipo_id_fkey,
  ADD CONSTRAINT invitados_equipo_id_fkey
  FOREIGN KEY (equipo_id) REFERENCES public.equipos(id) ON DELETE SET NULL;


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 7: equipo_jugadores
-- ══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.equipo_jugadores (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id     uuid        NOT NULL REFERENCES public.clubs(id),
  equipo_id   uuid        NOT NULL REFERENCES public.equipos ON DELETE CASCADE,
  player_id   uuid        NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
  created_at  timestamptz DEFAULT now(),
  UNIQUE (equipo_id, player_id)
);

ALTER TABLE public.equipo_jugadores ENABLE ROW LEVEL SECURITY;


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 8: push_subscriptions
-- ══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id     uuid        NOT NULL REFERENCES public.clubs(id),
  player_id   uuid        NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
  endpoint    text        NOT NULL,
  p256dh      text        NOT NULL,
  auth        text        NOT NULL,
  created_at  timestamptz DEFAULT now(),
  UNIQUE (player_id, endpoint)
);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_club ON public.push_subscriptions(club_id);


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 9: player_knowledge
-- Admin-curated data used by team balancer AI.
-- ══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.player_knowledge (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id        uuid        NOT NULL REFERENCES public.clubs(id),
  username       text        NOT NULL,
  skill_override text,       -- 'high' | 'medium' | 'unknown'
  roles          text[]      DEFAULT '{}',
  traits         text[]      DEFAULT '{}',
  notes          text        DEFAULT '',
  updated_at     timestamptz DEFAULT now(),
  UNIQUE (club_id, username)
);

ALTER TABLE public.player_knowledge ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_player_knowledge_club ON public.player_knowledge(club_id);


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 10: balancer_feedback
-- ══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.balancer_feedback (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id     uuid        NOT NULL REFERENCES public.clubs(id),
  feedback    text        NOT NULL,
  admin_id    uuid        REFERENCES public.profiles ON DELETE SET NULL,
  created_at  timestamptz DEFAULT now()
);

ALTER TABLE public.balancer_feedback ENABLE ROW LEVEL SECURITY;


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 11: votos_reconocimiento
-- One vote per category per voter per match.
-- ══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.votos_reconocimiento (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id     uuid        NOT NULL REFERENCES public.clubs(id),
  partido_id  uuid        NOT NULL REFERENCES public.partidos ON DELETE CASCADE,
  votante_id  uuid        NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
  votado_id   uuid        NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
  categoria   text        NOT NULL,
  created_at  timestamptz DEFAULT now(),
  UNIQUE (partido_id, votante_id, categoria)
);

ALTER TABLE public.votos_reconocimiento ENABLE ROW LEVEL SECURITY;


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 12: player_badges
-- ══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.player_badges (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id      uuid        NOT NULL REFERENCES public.clubs(id),
  player_id    uuid        NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
  badge_id     text        NOT NULL,
  badge_emoji  text        NOT NULL,
  badge_nombre text        NOT NULL,
  partido_id   uuid        REFERENCES public.partidos ON DELETE SET NULL,
  earned_at    timestamptz DEFAULT now(),
  CONSTRAINT player_badges_unique_player_badge_partido
    UNIQUE (player_id, badge_id, partido_id)
);

ALTER TABLE public.player_badges ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_player_badges_club ON public.player_badges(club_id);


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 13: evaluaciones_carta
-- FIFA-style player evaluation cards.
-- ══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.evaluaciones_carta (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id        uuid        NOT NULL REFERENCES public.clubs(id),
  player_id      uuid        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,

  -- Raw answers: { res: [1,4,3,2,5], fis: [...], def: [...], ata: [...], tec: [...], dis: [...] }
  answers        jsonb       NOT NULL DEFAULT '{}',

  -- Calculated stats (45 + score*2 formula; range 55–95)
  stat_res       integer,
  stat_fis       integer,
  stat_def       integer,
  stat_ata       integer,
  stat_tec       integer,
  stat_dis       integer,
  ovr            integer,
  tier           text,       -- 'bronce_bajo' | 'bronce_alto' | 'plata' | 'oro' | 'crack' | 'leyenda'

  -- Basic info from the form
  posicion_carta text,       -- 'arquero' | 'defensa' | 'lateral' | 'volante' | 'extremo' | 'delantero'
  pierna         text,       -- 'derecha' | 'izquierda' | 'ambas'

  -- Admin workflow
  aprobado       boolean     NOT NULL DEFAULT false,
  aprobado_por   uuid        REFERENCES public.profiles(id),
  aprobado_at    timestamptz,
  notas_admin    text,
  rechazado      boolean     NOT NULL DEFAULT false,

  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (player_id)
);

ALTER TABLE public.evaluaciones_carta ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_evaluaciones_carta_club ON public.evaluaciones_carta(club_id);


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 14: activity_log
-- ══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.activity_log (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id     uuid        NOT NULL REFERENCES public.clubs(id),
  user_id     uuid        REFERENCES public.profiles ON DELETE SET NULL,
  username    text,
  accion      text        NOT NULL,
  detalles    jsonb,
  ip          text,
  created_at  timestamptz DEFAULT now()
);

ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_activity_log_club ON public.activity_log(club_id);


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 15: notificaciones_pendientes
-- Queue for "promovido" emails when a waiting-list spot opens.
-- ══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.notificaciones_pendientes (
  id            uuid        PRIMARY KEY DEFAULT uuid_generate_v4(),
  club_id       uuid        NOT NULL REFERENCES public.clubs(id),
  player_id     uuid        REFERENCES public.profiles ON DELETE CASCADE,
  email         text        NOT NULL,
  username      text        NOT NULL,
  partido_id    uuid        REFERENCES public.partidos ON DELETE CASCADE,
  fecha_partido date,
  tipo          text        NOT NULL DEFAULT 'promovido',
  enviado       boolean     NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notificaciones_pendientes ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_notificaciones_club ON public.notificaciones_pendientes(club_id);


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 16: app_settings
-- Key→jsonb store for runtime toggles configurable from admin panel.
-- Primary key is (club_id, key) — one settings namespace per club.
-- ══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.app_settings (
  club_id     uuid        NOT NULL REFERENCES public.clubs(id),
  key         text        NOT NULL,
  value       jsonb       NOT NULL DEFAULT 'true',
  updated_at  timestamptz DEFAULT now(),
  updated_by  uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  PRIMARY KEY (club_id, key)
);

-- Seed default notification toggles for MBA FC
INSERT INTO public.app_settings (club_id, key, value) VALUES
  ('a0000000-0000-0000-0000-000000000001', 'notif_apertura',     'true'),
  ('a0000000-0000-0000-0000-000000000001', 'notif_recordatorio', 'true'),
  ('a0000000-0000-0000-0000-000000000001', 'notif_cupos',        'true'),
  ('a0000000-0000-0000-0000-000000000001', 'notif_invitados',    'true'),
  ('a0000000-0000-0000-0000-000000000001', 'email_apertura',     'true'),
  ('a0000000-0000-0000-0000-000000000001', 'email_recordatorio', 'true')
ON CONFLICT (club_id, key) DO NOTHING;


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 17: (libre — bug_reports se eliminó)
-- La tabla y el bucket bug-screenshots existían sin una sola línea de app que
-- los usara. Ver 20260917_quitar_bug_reports.sql. El número se deja quieto para
-- no renumerar las secciones de abajo.
-- ══════════════════════════════════════════════════════════════════════════════


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 19: RLS Policies
-- Pattern: users see data from their own club only.
-- Superadmin bypasses all club scoping.
-- ══════════════════════════════════════════════════════════════════════════════

-- ── clubs ────────────────────────────────────────────────────────────────────

CREATE POLICY "Superadmin full access on clubs"
  ON public.clubs FOR ALL TO authenticated
  USING ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin');

CREATE POLICY "Admin reads own club"
  ON public.clubs FOR SELECT TO authenticated
  USING (id = (SELECT club_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Admin updates own club"
  ON public.clubs FOR UPDATE TO authenticated
  USING (
    id = (SELECT club_id FROM public.profiles WHERE id = auth.uid())
    AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('admin', 'superadmin')
  );

-- ── profiles ──────────────────────────────────────────────────────────────────

-- All authenticated users see profiles in their club
CREATE POLICY "Ver perfiles del club"
  ON public.profiles FOR SELECT TO authenticated
  USING (
    club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid())
    OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin'
  );

-- Users update own profile
CREATE POLICY "Usuario actualiza propio perfil"
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id);

-- Admin updates any profile in same club
CREATE POLICY "Admin actualiza perfiles del club"
  ON public.profiles FOR UPDATE TO authenticated
  USING (
    club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid())
    AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('admin', 'superadmin')
  );

-- Insert: new user self-registers with club_id
CREATE POLICY "Insert propio perfil"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id);

-- ── partidos ──────────────────────────────────────────────────────────────────

CREATE POLICY "Ver partidos del club"
  ON public.partidos FOR SELECT TO authenticated
  USING (
    club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid())
    OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin'
  );

CREATE POLICY "Admin modifica partidos del club"
  ON public.partidos FOR ALL TO authenticated
  USING (
    club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid())
    AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('admin', 'superadmin')
  );

-- ── inscripciones ─────────────────────────────────────────────────────────────

CREATE POLICY "Ver inscripciones del club"
  ON public.inscripciones FOR SELECT TO authenticated
  USING (club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Usuario se inscribe"
  ON public.inscripciones FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = player_id
    AND club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Usuario cancela inscripción"
  ON public.inscripciones FOR DELETE TO authenticated
  USING (auth.uid() = player_id);

CREATE POLICY "Admin gestiona inscripciones del club"
  ON public.inscripciones FOR ALL TO authenticated
  USING (
    club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid())
    AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('admin', 'superadmin')
  );

-- ── invitados ─────────────────────────────────────────────────────────────────

CREATE POLICY "Club members access invitados"
  ON public.invitados FOR ALL TO authenticated
  USING (club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid()));

-- ── equipos ───────────────────────────────────────────────────────────────────

CREATE POLICY "Club members leen equipos"
  ON public.equipos FOR SELECT TO authenticated
  USING (club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Admin gestiona equipos del club"
  ON public.equipos FOR ALL TO authenticated
  USING (
    club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid())
    AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('admin', 'superadmin')
  );

-- ── equipo_jugadores ──────────────────────────────────────────────────────────

CREATE POLICY "Club members leen equipo_jugadores"
  ON public.equipo_jugadores FOR ALL TO authenticated
  USING (club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid()));

-- ── push_subscriptions ────────────────────────────────────────────────────────

CREATE POLICY "Own push subscriptions"
  ON public.push_subscriptions FOR ALL TO authenticated
  USING (player_id = auth.uid());

-- ── player_knowledge ──────────────────────────────────────────────────────────

CREATE POLICY "Admin ve player_knowledge del club"
  ON public.player_knowledge FOR ALL TO authenticated
  USING (
    club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid())
    AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('admin', 'superadmin')
  );

-- ── balancer_feedback ─────────────────────────────────────────────────────────

CREATE POLICY "Admin ve balancer_feedback del club"
  ON public.balancer_feedback FOR ALL TO authenticated
  USING (
    club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid())
    AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('admin', 'superadmin')
  );

-- ── votos_reconocimiento ──────────────────────────────────────────────────────

CREATE POLICY "Club members votan"
  ON public.votos_reconocimiento FOR ALL TO authenticated
  USING (club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid()));

-- ── player_badges ─────────────────────────────────────────────────────────────

CREATE POLICY "Ver badges del club"
  ON public.player_badges FOR SELECT TO authenticated
  USING (club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Admin gestiona badges del club"
  ON public.player_badges FOR ALL TO authenticated
  USING (
    club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid())
    AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('admin', 'superadmin')
  );

-- ── evaluaciones_carta ────────────────────────────────────────────────────────

CREATE POLICY "Player ve propia carta"
  ON public.evaluaciones_carta FOR SELECT TO authenticated
  USING (auth.uid() = player_id);

CREATE POLICY "Cartas aprobadas visibles al club"
  ON public.evaluaciones_carta FOR SELECT TO authenticated
  USING (
    aprobado = true
    AND club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND aprobado = true AND NOT baneado
    )
  );

CREATE POLICY "Player inserta propia carta"
  ON public.evaluaciones_carta FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = player_id);

CREATE POLICY "Player actualiza carta (antes de aprobar)"
  ON public.evaluaciones_carta FOR UPDATE TO authenticated
  USING (auth.uid() = player_id AND aprobado = false AND rechazado = false);

CREATE POLICY "Admin gestiona cartas del club"
  ON public.evaluaciones_carta FOR ALL TO authenticated
  USING (
    club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid())
    AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('admin', 'superadmin')
  );

-- ── activity_log ──────────────────────────────────────────────────────────────

CREATE POLICY "Admin ve activity_log del club"
  ON public.activity_log FOR ALL TO authenticated
  USING (
    club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid())
    AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('admin', 'superadmin')
  );

-- ── notificaciones_pendientes ─────────────────────────────────────────────────

CREATE POLICY "Admin ve notificaciones del club"
  ON public.notificaciones_pendientes FOR ALL TO authenticated
  USING (
    club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid())
    AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('admin', 'superadmin')
  );

-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 20: Functions & Triggers
-- ══════════════════════════════════════════════════════════════════════════════

-- ── handle_new_user: create profile row on signup (club-aware) ────────────────

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_club_id uuid;
BEGIN
  -- Read club_id from auth metadata; fall back to MBA FC
  v_club_id := COALESCE(
    (new.raw_user_meta_data->>'club_id')::uuid,
    'a0000000-0000-0000-0000-000000000001'::uuid
  );

  INSERT INTO public.profiles (
    id,
    email,
    username,
    ip_registro,
    club_id,
    role,
    aprobado
  ) VALUES (
    new.id,
    new.email,
    COALESCE(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'ip_registro',
    v_club_id,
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

-- ── inscribir_jugador: enroll player with confirmado/espera logic ─────────────

CREATE OR REPLACE FUNCTION public.inscribir_jugador(
  p_partido_id uuid,
  p_jugador_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_confirmados        int;
  v_cupos              int;
  v_max_espera         int;
  v_partido            record;
  v_jugador            record;
  v_nueva_inscripcion  record;
BEGIN
  SELECT * INTO v_partido FROM public.partidos WHERE id = p_partido_id;
  IF NOT FOUND THEN
    RETURN json_build_object('error', 'Partido no encontrado');
  END IF;
  IF NOT v_partido.inscripcion_abierta THEN
    RETURN json_build_object('error', 'Inscripción no está abierta');
  END IF;

  SELECT * INTO v_jugador FROM public.profiles WHERE id = p_jugador_id;
  IF v_jugador.baneado THEN
    RETURN json_build_object('error', 'Jugador baneado');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.inscripciones
    WHERE partido_id = p_partido_id AND player_id = p_jugador_id
      AND estado IN ('confirmado', 'espera')
  ) THEN
    RETURN json_build_object('error', 'Ya estás inscrito en este partido');
  END IF;

  SELECT count(*) INTO v_confirmados
  FROM public.inscripciones
  WHERE partido_id = p_partido_id AND estado = 'confirmado';

  IF v_confirmados < v_partido.cupos_total THEN
    INSERT INTO public.inscripciones (club_id, partido_id, player_id, estado)
    VALUES (v_partido.club_id, p_partido_id, p_jugador_id, 'confirmado')
    RETURNING * INTO v_nueva_inscripcion;
    RETURN json_build_object('estado', 'confirmado', 'id', v_nueva_inscripcion.id);
  ELSE
    SELECT COALESCE(MAX(posicion_espera), 0) + 1 INTO v_max_espera
    FROM public.inscripciones
    WHERE partido_id = p_partido_id AND estado = 'espera';

    INSERT INTO public.inscripciones (club_id, partido_id, player_id, estado, posicion_espera)
    VALUES (v_partido.club_id, p_partido_id, p_jugador_id, 'espera', v_max_espera)
    RETURNING * INTO v_nueva_inscripcion;
    RETURN json_build_object('estado', 'espera', 'posicion', v_max_espera, 'id', v_nueva_inscripcion.id);
  END IF;
END;
$$;

-- ── cancelar_inscripcion: cancel + promote first in waiting list ──────────────

CREATE OR REPLACE FUNCTION public.cancelar_inscripcion(
  p_inscripcion_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_inscripcion      record;
  v_primero_espera   record;
BEGIN
  SELECT * INTO v_inscripcion FROM public.inscripciones WHERE id = p_inscripcion_id;
  IF NOT FOUND THEN
    RETURN json_build_object('error', 'Inscripción no encontrada');
  END IF;

  UPDATE public.inscripciones SET estado = 'cancelado' WHERE id = p_inscripcion_id;

  IF v_inscripcion.estado = 'confirmado' THEN
    SELECT * INTO v_primero_espera
    FROM public.inscripciones
    WHERE partido_id = v_inscripcion.partido_id AND estado = 'espera'
    ORDER BY posicion_espera ASC
    LIMIT 1;

    IF FOUND THEN
      UPDATE public.inscripciones
      SET estado = 'confirmado', posicion_espera = null
      WHERE id = v_primero_espera.id;

      UPDATE public.inscripciones
      SET posicion_espera = posicion_espera - 1
      WHERE partido_id = v_inscripcion.partido_id AND estado = 'espera';

      RETURN json_build_object('ok', true, 'promovido', v_primero_espera.player_id);
    END IF;
  END IF;

  RETURN json_build_object('ok', true, 'promovido', null);
END;
$$;

-- ── promover_espera: promote first waiting player (used by RPC) ───────────────

CREATE OR REPLACE FUNCTION public.promover_espera(p_partido_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_primero record;
BEGIN
  SELECT * INTO v_primero
  FROM public.inscripciones
  WHERE partido_id = p_partido_id AND estado = 'espera'
  ORDER BY posicion_espera ASC
  LIMIT 1;

  IF FOUND THEN
    UPDATE public.inscripciones
    SET estado = 'confirmado', posicion_espera = null
    WHERE id = v_primero.id;

    UPDATE public.inscripciones
    SET posicion_espera = posicion_espera - 1
    WHERE partido_id = p_partido_id AND estado = 'espera';
  END IF;
END;
$$;

-- ── siguiente_posicion_espera: next available espera slot ─────────────────────

CREATE OR REPLACE FUNCTION public.siguiente_posicion_espera(p_partido_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_max integer;
BEGIN
  SELECT COALESCE(MAX(posicion_espera), 0) + 1 INTO v_max
  FROM public.inscripciones
  WHERE partido_id = p_partido_id AND estado = 'espera';
  RETURN v_max;
END;
$$;

-- ── generar_partidos_proximos: club-aware, any day of week ────────────────────

CREATE OR REPLACE FUNCTION public.generar_partidos_proximos(
  p_club_id    uuid,
  p_dias_juego text[]  DEFAULT ARRAY['martes', 'viernes'],
  p_semanas    integer DEFAULT 8
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_fecha      date;
  v_dia        integer;
  v_dia_nombre text;
  -- Spanish day names indexed by DOW (0=Sunday)
  v_dias_nombres text[] := ARRAY['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
BEGIN
  FOR i IN 0..(p_semanas * 7) LOOP
    v_fecha      := current_date + i;
    v_dia        := extract(dow FROM v_fecha);
    v_dia_nombre := v_dias_nombres[v_dia + 1];

    IF v_dia_nombre = ANY(p_dias_juego) THEN
      INSERT INTO public.partidos (club_id, fecha, dia_semana)
      VALUES (p_club_id, v_fecha, v_dia_nombre)
      ON CONFLICT (club_id, fecha) DO NOTHING;
    END IF;
  END LOOP;
END;
$$;

-- ── actualizar_inscripciones_abiertas: time-based open/close ─────────────────
-- Call via pg_cron or manually. Now uses club-specific apertura config.

CREATE OR REPLACE FUNCTION public.actualizar_inscripciones_abiertas()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_now  timestamptz := now() AT TIME ZONE 'America/Bogota';
  v_rec  record;
BEGIN
  -- Open partidos whose apertura window has arrived and aren't yet open
  FOR v_rec IN
    SELECT p.id
    FROM public.partidos p
    WHERE p.inscripcion_abierta = false
      AND p.fecha >= current_date
      AND (current_date + p.hora_apertura::interval) <=
          (p.fecha - (p.dias_antes_apertura || ' days')::interval + p.hora_apertura::interval)
      AND v_now::time >= p.hora_apertura
  LOOP
    UPDATE public.partidos SET inscripcion_abierta = true WHERE id = v_rec.id;
  END LOOP;

  -- Close partidos that have already been played
  UPDATE public.partidos SET inscripcion_abierta = false
  WHERE fecha < current_date AND inscripcion_abierta = true;
END;
$$;


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 22: fondo_movimientos
-- El libro de la plata del club. Ver 20261112_fondo_movimientos.sql.
-- RLS activo y CERO políticas a propósito: el navegador no lee ni escribe esta
-- tabla; todo pasa por api/admin con la service key.
-- ══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.fondo_movimientos (
  id           uuid        PRIMARY KEY DEFAULT uuid_generate_v4(),
  club_id      uuid        NOT NULL REFERENCES public.clubs(id),
  fecha        date        NOT NULL,
  tipo         text        NOT NULL
                           CHECK (tipo IN ('aporte','gasto','ajuste','sin_recoger','pendiente')),
  monto        integer     NOT NULL,
  partido_id   uuid        REFERENCES public.partidos(id) ON DELETE SET NULL,
  encargado_id uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  concepto     text,
  created_by   uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fondo_signo CHECK (
       (tipo = 'aporte' AND monto >  0)
    OR (tipo = 'gasto'  AND monto <  0)
    OR (tipo = 'ajuste' AND monto <> 0)
    OR (tipo IN ('sin_recoger','pendiente') AND monto = 0)
  ),
  CONSTRAINT fondo_partido_requerido CHECK (
    tipo NOT IN ('sin_recoger','pendiente') OR partido_id IS NOT NULL
  )
);

ALTER TABLE public.fondo_movimientos ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_fondo_club_fecha
  ON public.fondo_movimientos(club_id, fecha);

-- Un solo renglón de fondo por partido.
CREATE UNIQUE INDEX IF NOT EXISTS idx_fondo_un_renglon_por_partido
  ON public.fondo_movimientos(partido_id)
  WHERE partido_id IS NOT NULL AND tipo IN ('aporte','sin_recoger','pendiente');


-- ══════════════════════════════════════════════════════════════════════════════
-- SECTION 21: Additional Indexes
-- ══════════════════════════════════════════════════════════════════════════════

CREATE INDEX IF NOT EXISTS idx_inscripciones_partido ON public.inscripciones(partido_id);
CREATE INDEX IF NOT EXISTS idx_inscripciones_player  ON public.inscripciones(player_id);
CREATE INDEX IF NOT EXISTS idx_votos_partido          ON public.votos_reconocimiento(partido_id);
CREATE INDEX IF NOT EXISTS idx_badges_player          ON public.player_badges(player_id);
CREATE INDEX IF NOT EXISTS idx_badges_partido         ON public.player_badges(partido_id);

-- ══════════════════════════════════════════════════════════════════════════════
-- END OF SCHEMA
-- ══════════════════════════════════════════════════════════════════════════════


-- ▼▼▼ 20260528_notif_timestamps.sql
-- Per-match notification timestamps
-- Replaces global-settings timing logic with explicit per-match schedule.
ALTER TABLE public.partidos
  ADD COLUMN IF NOT EXISTS notif_apertura_at  timestamptz,
  ADD COLUMN IF NOT EXISTS notif_recordatorio_at timestamptz;

-- notif_apertura_sent and notif_recordatorio_sent already exist on the table.
-- These new columns hold WHEN to send; sent booleans track IF already sent.


-- ▼▼▼ 20260607_player_thumbs.sql
-- ════════════════════════════════════════════════════════════════════════════
-- Peer thumbs up/down per match. Feeds the player rating (Phase 2).
-- One thumb per (match, voter, target). Run once in Supabase SQL editor.
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.player_thumbs (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id     uuid        NOT NULL REFERENCES public.clubs(id),
  partido_id  uuid        NOT NULL REFERENCES public.partidos ON DELETE CASCADE,
  votante_id  uuid        NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
  votado_id   uuid        NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
  value       smallint    NOT NULL CHECK (value IN (-1, 1)),
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (partido_id, votante_id, votado_id)
);

ALTER TABLE public.player_thumbs ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_player_thumbs_votado ON public.player_thumbs(votado_id, created_at);
CREATE INDEX IF NOT EXISTS idx_player_thumbs_partido ON public.player_thumbs(partido_id);

-- Read within own club. Writes go through the service-role API (validated there),
-- so no INSERT policy for authenticated — anon/authenticated cannot write directly.
CREATE POLICY "thumbs club read"
  ON public.player_thumbs FOR SELECT TO authenticated
  USING (club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid()));


-- ▼▼▼ 20260607_posiciones_array.sql
-- ════════════════════════════════════════════════════════════════════════════
-- Allow up to 2 positions per player. Adds posiciones text[]; backfills from the
-- existing single `posicion`. `posicion` stays = posiciones[0] for back-compat.
-- Run once in Supabase SQL editor.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS posiciones text[] NOT NULL DEFAULT '{}';

-- Backfill: copy current single posicion into the array (skip 'cualquiera'/null)
UPDATE public.profiles
SET posiciones = ARRAY[posicion]
WHERE (posiciones = '{}' OR posiciones IS NULL)
  AND posicion IS NOT NULL
  AND posicion <> 'cualquiera';


-- ▼▼▼ 20260612_notif_cupos_sent.sql
-- ════════════════════════════════════════════════════════════════════════════
-- Once-only flag for the "cupos disponibles" push. The cron now runs every
-- minute; without this flag the cupos push repeated every minute while the
-- inscription window was open. Run once in Supabase SQL editor.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.partidos
  ADD COLUMN IF NOT EXISTS notif_cupos_sent boolean NOT NULL DEFAULT false;


-- ▼▼▼ 20260612_partido_lugar.sql
-- ════════════════════════════════════════════════════════════════════════════
-- Venue per match. Run once in Supabase SQL editor.
-- Venue list itself lives in app_settings key 'ubicaciones' (one per line,
-- first line = default) — no separate table needed.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.partidos
  ADD COLUMN IF NOT EXISTS lugar text;


-- ▼▼▼ 20260724_rating_v2.sql
-- ════════════════════════════════════════════════════════════════════════════
-- Rating v2 — stateful, earned-on-the-field score.
--
-- The old system based the score on a self-reported FIFA card (OVR) plus a
-- capped modifier. Players self-rated high, the card froze once approved, and
-- nothing pulled the score down. This replaces it with a stateful 1–5 rating
-- that starts at 3.0 and moves by tiny per-match deltas (±0.02), so the number
-- reflects current, real activity and results.
--
-- profiles.habilidad becomes the single source of truth for the rating.
-- The FIFA card (evaluaciones_carta) is removed. The photo lives on
-- profiles.avatar_url and is untouched.
-- Run once in the Supabase SQL editor.
-- ════════════════════════════════════════════════════════════════════════════

-- 1. Reset everyone to the neutral starting rating. Fresh season, 3.0 for all.
UPDATE public.profiles SET habilidad = 3.0;

-- 2. Ledger of applied per-match rating deltas.
--    UNIQUE(partido_id, player_id) makes delta application idempotent, and the
--    stored delta lets us reverse a match cleanly (e.g. admin reopens voting).
CREATE TABLE IF NOT EXISTS public.rating_events (
  id            uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id       uuid         NOT NULL REFERENCES public.clubs(id),
  player_id     uuid         NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  partido_id    uuid         NOT NULL REFERENCES public.partidos(id) ON DELETE CASCADE,
  delta         numeric(5,3) NOT NULL,
  motivos       jsonb        NOT NULL DEFAULT '[]',
  rating_after  numeric(4,3) NOT NULL,
  created_at    timestamptz  NOT NULL DEFAULT now(),
  UNIQUE (partido_id, player_id)
);

ALTER TABLE public.rating_events ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_rating_events_player  ON public.rating_events(player_id, created_at);
CREATE INDEX IF NOT EXISTS idx_rating_events_partido ON public.rating_events(partido_id);

-- Read within own club. Writes go through the service-role API only.
CREATE POLICY "rating_events club read"
  ON public.rating_events FOR SELECT TO authenticated
  USING (club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid()));

-- 3. Kill the FIFA card. Photo (profiles.avatar_url) is independent and stays.
DROP TABLE IF EXISTS public.evaluaciones_carta CASCADE;


-- ▼▼▼ 20260729_evaluaciones_ya_abiertas.sql
-- ════════════════════════════════════════════════════════════════════════════
-- Fix: closing evaluaciones didn't stick — the cron kept re-opening them.
--
-- The cron (runs every minute) auto-opens evaluaciones for yesterday's match
-- whenever it finds them closed. That check was stateless, so it couldn't tell
-- "never opened yet" from "the admin just closed them on purpose" — within a
-- minute of closing, it opened them right back up.
--
-- This flag records that a match's evaluaciones have been opened once, so the
-- auto-open fires a single time and an admin's close is final.
-- Run once in the Supabase SQL editor.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.partidos
  ADD COLUMN IF NOT EXISTS evaluaciones_ya_abiertas boolean NOT NULL DEFAULT false;

-- Backfill: every past match has already had its chance to open, so mark them
-- all. Without this the cron would re-open yesterday's match one last time.
UPDATE public.partidos
  SET evaluaciones_ya_abiertas = true
  WHERE fecha < CURRENT_DATE OR evaluaciones_abiertas = true;


-- ▼▼▼ 20260802_invitados_email_y_guardados.sql
-- ════════════════════════════════════════════════════════════════════════════
-- Invitados: optional email + a per-player saved-guest address book.
--
-- 1. invitados.email — optional. When set, the guest is emailed directly the
--    moment they get a spot, instead of only telling the player who invited them.
-- 2. invitados_guardados — players keep their regulars here (name + email) so
--    they don't retype them every match.
-- Run once in the Supabase SQL editor.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.invitados
  ADD COLUMN IF NOT EXISTS email text;

-- Sent-once guard so a guest isn't emailed again on every cron tick.
ALTER TABLE public.invitados
  ADD COLUMN IF NOT EXISTS notif_confirmado_sent boolean NOT NULL DEFAULT false;

-- Guests already confirmed shouldn't get a surprise email about a past match.
UPDATE public.invitados SET notif_confirmado_sent = true WHERE estado = 'confirmado';

CREATE TABLE IF NOT EXISTS public.invitados_guardados (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id     uuid        NOT NULL REFERENCES public.clubs(id),
  player_id   uuid        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  nombre      text        NOT NULL,
  email       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  -- One entry per name per player; keeps the list from filling with duplicates.
  UNIQUE (player_id, nombre)
);

ALTER TABLE public.invitados_guardados ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_invitados_guardados_player
  ON public.invitados_guardados(player_id, nombre);

-- A player only ever sees and edits their own saved guests. Writes also go
-- through the service-role API, which re-checks ownership.
DROP POLICY IF EXISTS "invitados_guardados own read" ON public.invitados_guardados;
CREATE POLICY "invitados_guardados own read"
  ON public.invitados_guardados FOR SELECT TO authenticated
  USING (player_id = auth.uid());


-- ▼▼▼ 20260808_alineacion_votos.sql
-- ════════════════════════════════════════════════════════════════════════════
-- Player reactions to the suggested lineup.
--
-- At the club's promo hour the draft is generated automatically; players get to
-- say whether it looks even. One vote per player per match, changeable until
-- the admin confirms. The admin sees the tally while reviewing the draft.
-- Run once in the Supabase SQL editor.
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.alineacion_votos (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id     uuid        NOT NULL REFERENCES public.clubs(id),
  partido_id  uuid        NOT NULL REFERENCES public.partidos(id) ON DELETE CASCADE,
  player_id   uuid        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  -- 1 = looks even, -1 = looks lopsided
  voto        smallint    NOT NULL CHECK (voto IN (-1, 1)),
  comentario  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (partido_id, player_id)
);

ALTER TABLE public.alineacion_votos ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_alineacion_votos_partido
  ON public.alineacion_votos(partido_id);

-- Read within own club (the admin panel shows the tally; players see the count).
-- Writes go through the service-role API, which checks the player actually
-- plays in that match.
CREATE POLICY "alineacion_votos club read"
  ON public.alineacion_votos FOR SELECT TO authenticated
  USING (club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid()));

-- Track that the draft was auto-generated, so the every-minute cron does it
-- once and never overwrites an admin's edits.
ALTER TABLE public.partidos
  ADD COLUMN IF NOT EXISTS equipos_autogenerados boolean NOT NULL DEFAULT false;

-- Existing matches already have their teams handled; don't retro-generate.
UPDATE public.partidos SET equipos_autogenerados = true WHERE fecha <= CURRENT_DATE;


-- ▼▼▼ 20260828_notif_dia_antes_sent.sql
-- ════════════════════════════════════════════════════════════════════════════
-- URGENT: partidos.notif_dia_antes_sent was referenced by the cron but never
-- created by any migration.
--
-- The cron selects it in the query that drives the whole per-match section, so
-- PostgREST failed the query, `partidos` came back empty, and everything in
-- that loop silently did nothing: the day-before reminder, the "cupos
-- disponibles" push, the 2 PM guest promotion and the auto-generated team
-- draft. It fails quietly, which is why it went unnoticed.
-- Run this in the Supabase SQL editor.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.partidos
  ADD COLUMN IF NOT EXISTS notif_dia_antes_sent boolean NOT NULL DEFAULT false;

-- Past matches shouldn't fire a "match is tomorrow" reminder.
UPDATE public.partidos
  SET notif_dia_antes_sent = true
  WHERE fecha < CURRENT_DATE;


-- ▼▼▼ 20260903_rls_anon_lockdown.sql
-- ════════════════════════════════════════════════════════════════════════════
-- URGENT — `profiles` and `invitados` are readable by anyone.
--
-- Verified against production with the public anon key and NO session:
--     profiles   38 of 38 rows returned  (email, ip_registro, role, habilidad)
--     invitados  25 of 25 rows returned  (guest names and emails)
-- Every other table filtered correctly to 0 rows, so this is specific to these
-- two: a permissive policy is granting `anon` full read.
--
-- The anon key ships inside every browser bundle, so this is public data today.
--
-- Before running this, deploy the code change that moves the login, signup and
-- password-recovery lookups to /api/auth/resolver — those three screens read
-- `profiles` before a session exists and would otherwise break.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.profiles  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitados ENABLE ROW LEVEL SECURITY;

-- Drop any policy that grants the anon role access to these tables. Named
-- variants from earlier schema iterations are dropped explicitly; the DO block
-- then sweeps up anything else still open to anon.
DROP POLICY IF EXISTS "Lectura de perfiles"        ON public.profiles;
DROP POLICY IF EXISTS "Perfiles visibles"          ON public.profiles;
DROP POLICY IF EXISTS "Public profiles are viewable" ON public.profiles;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.profiles;

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('profiles', 'invitados')
      -- 'anon' explicitly listed, or {public} which includes anon
      AND ('anon' = ANY(roles) OR 'public' = ANY(roles))
  LOOP
    EXECUTE format('DROP POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
    RAISE NOTICE 'dropped anon-readable policy % on %', r.policyname, r.tablename;
  END LOOP;
END $$;

-- Re-assert the intended reads for signed-in club members. CREATE OR REPLACE
-- isn't available for policies, so drop-then-create keeps this re-runnable.
DROP POLICY IF EXISTS "Ver perfiles del club" ON public.profiles;
CREATE POLICY "Ver perfiles del club"
  ON public.profiles FOR SELECT TO authenticated
  USING (club_id = (SELECT club_id FROM public.profiles p WHERE p.id = auth.uid()));

-- invitados: members read their club's guests; every write goes through the
-- service-role API, which enforces the guest limit, the signup window and
-- ownership. The previous FOR ALL policy let a member insert a confirmed guest
-- directly and skip all of it.
DROP POLICY IF EXISTS "Club members access invitados" ON public.invitados;
DROP POLICY IF EXISTS "Club members leen invitados"   ON public.invitados;
CREATE POLICY "Club members leen invitados"
  ON public.invitados FOR SELECT TO authenticated
  USING (club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid()));

-- Same shape on two more tables: read-only from the client, written only by the
-- API. FOR ALL let a member move themselves onto the winning team, or stuff
-- recognition votes (which feed badges, which feed the rating).
DROP POLICY IF EXISTS "Club members leen equipo_jugadores" ON public.equipo_jugadores;
CREATE POLICY "Club members leen equipo_jugadores"
  ON public.equipo_jugadores FOR SELECT TO authenticated
  USING (club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid()));

DROP POLICY IF EXISTS "Club members votan" ON public.votos_reconocimiento;
CREATE POLICY "Club members leen votos"
  ON public.votos_reconocimiento FOR SELECT TO authenticated
  USING (club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid()));

-- Verify afterwards: with the anon key and no session, all four must return 0.


-- ▼▼▼ 20260907_fix_profiles_recursion.sql
-- ════════════════════════════════════════════════════════════════════════════
-- HOTFIX — the app is down: "Club no encontrado", no avatar, cupos 0/14.
--
-- 20260903_rls_anon_lockdown.sql left profiles with a policy that queries
-- profiles inside its own USING clause:
--
--     USING (club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid()))
--
-- Postgres applies RLS to that inner SELECT too, so the policy recurses and
-- every read of profiles errors out. It was harmless before only because the
-- permissive anon policy was OR'd in front of it and short-circuited the
-- evaluation — dropping that policy is what exposed the recursion.
--
-- Fix: resolve the caller's club through a SECURITY DEFINER function, which
-- runs as the owner and therefore does not re-enter RLS.
-- Run this in the Supabase SQL editor. It supersedes nothing else in the
-- lockdown migration — anon stays locked out.
-- ════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.mi_club_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT club_id FROM public.profiles WHERE id = auth.uid()
$$;

REVOKE ALL ON FUNCTION public.mi_club_id() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.mi_club_id() TO authenticated;

-- profiles: own row always, plus everyone in the same club — no self-reference.
DROP POLICY IF EXISTS "Ver perfiles del club" ON public.profiles;
CREATE POLICY "Ver perfiles del club"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR club_id = public.mi_club_id());

-- The other lockdown policies subquery profiles from a *different* table, so
-- they never recursed. Point them at the function anyway: one way of resolving
-- the club, and it skips a nested RLS check on every row.
DROP POLICY IF EXISTS "Club members leen invitados" ON public.invitados;
CREATE POLICY "Club members leen invitados"
  ON public.invitados FOR SELECT TO authenticated
  USING (club_id = public.mi_club_id());

DROP POLICY IF EXISTS "Club members leen equipo_jugadores" ON public.equipo_jugadores;
CREATE POLICY "Club members leen equipo_jugadores"
  ON public.equipo_jugadores FOR SELECT TO authenticated
  USING (club_id = public.mi_club_id());

DROP POLICY IF EXISTS "Club members leen votos" ON public.votos_reconocimiento;
CREATE POLICY "Club members leen votos"
  ON public.votos_reconocimiento FOR SELECT TO authenticated
  USING (club_id = public.mi_club_id());

-- Sanity check: must return 0 rows for anon, and the app must load again.


-- ▼▼▼ 20260907_storage_policies.sql
-- ════════════════════════════════════════════════════════════════════════════
-- Storage policies, written down instead of living only in the dashboard.
--
-- Verified against production: `avatars` and `match-photos` are public buckets,
-- and an anonymous caller can LIST `avatars` — the folder names are user UUIDs,
-- so the whole member list is enumerable. Whether a member can overwrite
-- somebody else's avatar was impossible to tell, because no storage policy was
-- ever committed to this repo.
--
-- Public buckets serve files through /storage/v1/object/public/..., which does
-- not consult these policies, so tightening SELECT does not break displaying
-- avatars or match photos.
-- Run once in the Supabase SQL editor.
-- ════════════════════════════════════════════════════════════════════════════

-- Start from a clean slate for these two buckets so re-running is safe.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname LIKE 'mbafc_%'
  LOOP
    EXECUTE format('DROP POLICY %I ON storage.objects', r.policyname);
  END LOOP;
END $$;

-- ── avatars ────────────────────────────────────────────────────────────────
-- The browser uploads straight to `${auth.uid()}/avatar.png` (perfil page), so
-- writes are allowed only inside the caller's own folder. Without this, any
-- member could upload to another player's path and replace their photo.
CREATE POLICY "mbafc_avatars_insert_propio"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "mbafc_avatars_update_propio"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "mbafc_avatars_delete_propio"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Listing is what leaks the member ids. Signed-in users keep it; anonymous
-- callers lose it. Public file URLs are unaffected.
CREATE POLICY "mbafc_avatars_list_autenticados"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars');

-- ── match-photos ───────────────────────────────────────────────────────────
-- Uploaded only by /api/admin/foto with the service role, which bypasses RLS.
-- No client write policy on purpose; listing stays behind a session.
CREATE POLICY "mbafc_fotos_list_autenticados"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'match-photos');

-- Afterwards, confirm with the anon key that listing `avatars` returns nothing
-- while an avatar's public URL still loads.


-- ▼▼▼ 20260912_partido_jugado.sql
-- ════════════════════════════════════════════════════════════════════════════
-- "¿Se jugó el partido?" — an explicit answer instead of a side effect.
--
-- Until now "played" was inferred from equipos_confirmados (a team-builder flag)
-- and evaluaciones opened the day after regardless. The match now has its own
-- state, set one hour after kickoff:
--
--   jugado = NULL   → nobody has answered yet (admins see the question)
--   jugado = TRUE   → played: evaluaciones open, admins add score + photo
--   jugado = FALSE  → not played: nothing opens, ratings untouched
--
-- cierre_procesado is the cron's claim flag, so the kickoff+1h step (auto-mark
-- or ask the admins) runs exactly once per match.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.partidos
  ADD COLUMN IF NOT EXISTS jugado boolean,
  ADD COLUMN IF NOT EXISTS cierre_procesado boolean NOT NULL DEFAULT false;

-- Past matches: anything that shows signs of having been played is played.
UPDATE public.partidos
SET jugado = true
WHERE jugado IS NULL
  AND fecha < (now() AT TIME ZONE 'America/Bogota')::date
  AND (resultado IS NOT NULL OR evaluaciones_ya_abiertas OR equipos_confirmados);

-- Never ask about, or push for, matches that are already history.
UPDATE public.partidos
SET cierre_procesado = true
WHERE fecha < (now() AT TIME ZONE 'America/Bogota')::date;


-- ▼▼▼ 20260917_abstencion_reconocimientos.sql
-- ════════════════════════════════════════════════════════════════════════════
-- "No aplica" es una respuesta, no un silencio.
--
-- La pantalla de evaluación ya tenía el botón "No aplica", pero el cliente
-- filtraba esas categorías antes de enviar: no llegaba nada al servidor. Una
-- categoría donde los 14 dijeron "no aplica" se veía idéntica a una donde nadie
-- la miró, y un jugador que se abstuvo en todo y no puso pulgares recibía
-- "No hay evaluaciones válidas" — no podía enviar su evaluación.
--
-- Una abstención ahora es una fila con votado_id NULL. Cuenta como votante del
-- partido (sí participó) y no cuenta para ningún jugador en el conteo.
--
-- El UNIQUE (partido_id, votante_id, categoria) sigue aplicando: una sola
-- respuesta por categoría, sea voto o abstención.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.votos_reconocimiento
  ALTER COLUMN votado_id DROP NOT NULL;


-- ▼▼▼ 20260917_ausencia.sql
-- ════════════════════════════════════════════════════════════════════════════
-- Ausencia: an admin marks a player away (trip, injury) for a date range.
--
-- While absent the player doesn't lose rating for not signing up, doesn't get
-- "inscripciones abiertas" / "cupos" nudges, and cannot sign up on their own.
-- A match they do play (an admin added them) counts in full.
--
-- Set only through /api/admin (service role). Clients have no UPDATE policy on
-- profiles since 20260917_quitar_escrituras_de_cliente.sql, so a player can't
-- mark themselves absent to shield their rating.
--
-- ausente_desde is the day it was marked: recomputing an older match never
-- applies an absence retroactively.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS ausente_desde date,
  ADD COLUMN IF NOT EXISTS ausente_hasta date;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_ausencia_rango;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_ausencia_rango
  CHECK (
    (ausente_desde IS NULL AND ausente_hasta IS NULL)
    OR (ausente_desde IS NOT NULL AND ausente_hasta IS NOT NULL AND ausente_desde <= ausente_hasta)
  );

-- Check: both columns exist.
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name LIKE 'ausente_%';


-- ▼▼▼ 20260917_badges_votos.sql
-- ════════════════════════════════════════════════════════════════════════════
-- Cuántos votos sacó cada reconocimiento, guardado junto al reconocimiento.
--
-- La tarjeta de resultados (home e /historial) lee player_badges directo desde
-- el navegador y no mostraba el conteo. La salida fácil era que el cliente
-- leyera votos_reconocimiento y contara — y eso rompe el anonimato: las filas
-- traen votante_id, así que cualquiera con la consola abierta vería quién votó
-- a quién. El conteo se guarda aquí al cerrar la votación y el cliente nunca
-- ve un voto.
--
-- Por lo mismo se va la política que dejaba leer los votos desde el cliente:
-- ningún componente la usa (toda la lectura pasa por la service key en
-- /api/evaluaciones) y mientras existiera, "es anónimo" era mentira.
--
-- ── Sobre los bloqueos ──────────────────────────────────────────────────────
-- Corriendo los tres pasos juntos esto dio un deadlock contra la app viva: el
-- script toma lock exclusivo sobre player_badges y después lee
-- votos_reconocimiento, mientras una sesión de la app hacía lo contrario.
--
-- Por eso van SEPARADOS y en este orden. Cada paso es corto e idempotente, así
-- que si uno falla se vuelve a correr solo ese. lock_timeout convierte una
-- espera larga en un error limpio en vez de dejar la tabla trancada.
-- Si vuelve a chocar, córrelos de a uno, o con poco tráfico.
-- ════════════════════════════════════════════════════════════════════════════

SET lock_timeout = '5s';

-- ── PASO 1: la columna ──────────────────────────────────────────────────────
-- Metadato nada más (sin DEFAULT no reescribe la tabla): toma el lock exclusivo
-- un instante y lo suelta.
ALTER TABLE public.player_badges
  ADD COLUMN IF NOT EXISTS votos integer;

COMMENT ON COLUMN public.player_badges.votos IS
  'Votos con los que se ganó, al momento del conteo. NULL = reconocimiento anterior a esta columna.';


-- ── PASO 2: rellenar los que ya estaban ─────────────────────────────────────
-- Los votos siguen en votos_reconocimiento, así que los partidos viejos también
-- muestran su conteo. Solo toca filas con votos IS NULL: re-correrlo no repite
-- trabajo ni pisa lo que ya escribió el conteo nuevo.
UPDATE public.player_badges pb
SET votos = sub.n
FROM (
  SELECT partido_id, categoria, votado_id, count(*) AS n
  FROM public.votos_reconocimiento
  WHERE votado_id IS NOT NULL
  GROUP BY partido_id, categoria, votado_id
) sub
WHERE pb.votos IS NULL
  AND pb.partido_id = sub.partido_id
  AND pb.badge_id   = sub.categoria
  AND pb.player_id  = sub.votado_id;


-- ── PASO 3: cerrar la lectura de votos desde el cliente ─────────────────────
-- Los votos son anónimos: solo la API los lee, con la service key, que se salta
-- RLS. Sin política de SELECT, nadie los alcanza desde el navegador.
DROP POLICY IF EXISTS "Club members leen votos" ON public.votos_reconocimiento;
DROP POLICY IF EXISTS "Club members votan"      ON public.votos_reconocimiento;


-- ── Verificación ────────────────────────────────────────────────────────────
-- con_conteo debe ser > 0 si hay reconocimientos con votos guardados.
SELECT count(*) FILTER (WHERE votos IS NOT NULL) AS con_conteo,
       count(*)                                  AS total
FROM public.player_badges;

-- No debe quedar ninguna política sobre votos_reconocimiento.
SELECT policyname, cmd, roles
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'votos_reconocimiento';

-- Y con una sesión de jugador normal (no service key), esto debe dar 0:
--   SELECT count(*) FROM public.votos_reconocimiento;


-- ▼▼▼ 20260917_habilidad_precision.sql
-- ════════════════════════════════════════════════════════════════════════════
-- profiles.habilidad was rounding every rating to ONE decimal on write.
--
-- Verified 2026-09-17 against production (read-only): rating_events keeps the
-- exact value (rating_after 2.98, 3.08, 3.12) but profiles.habilidad holds 3.0
-- and 3.1 for 34 of 38 players. The column in production has a scale of 1,
-- whatever schema_current.sql says.
--
-- It doesn't just hide decimals, it freezes the rating: 3.00 − 0.02 = 2.98 is
-- stored as 3.0, and the next match starts from 3.0 again. Any delta under
-- 0.05 is erased on save, so only capped matches ever moved anyone.
--
-- Fix: give the column three decimals, then rebuild every rating from the
-- ledger. Deltas never depend on the current rating (only the 1–5 clamp does),
-- so 3.0 + the running sum of a player's deltas is the exact value the app
-- meant to store. rating_after is rewritten too, so the ledger reads true.
-- Safe to re-run.
-- ════════════════════════════════════════════════════════════════════════════

BEGIN;

ALTER TABLE public.profiles
  ALTER COLUMN habilidad TYPE numeric(4,3) USING habilidad::numeric(4,3);

ALTER TABLE public.rating_events
  ALTER COLUMN delta TYPE numeric(5,3) USING delta::numeric(5,3),
  ALTER COLUMN rating_after TYPE numeric(4,3) USING rating_after::numeric(4,3);

-- Running value per event, in the order the matches were applied.
UPDATE public.rating_events e
SET rating_after = LEAST(5, GREATEST(1, 3.0 + x.acumulado))
FROM (
  SELECT id, SUM(delta) OVER (PARTITION BY player_id ORDER BY created_at, id) AS acumulado
  FROM public.rating_events
) x
WHERE e.id = x.id;

-- Current rating = last running value. Players with no events keep theirs.
UPDATE public.profiles p
SET habilidad = LEAST(5, GREATEST(1, 3.0 + s.total))
FROM (
  SELECT player_id, SUM(delta) AS total
  FROM public.rating_events
  GROUP BY player_id
) s
WHERE p.id = s.player_id;

COMMIT;

-- Check: expect values like 2.760, 3.140 — not only multiples of 0.1.
SELECT username, habilidad
FROM public.profiles
WHERE aprobado
ORDER BY habilidad DESC;


-- ▼▼▼ 20260917_quitar_escrituras_de_cliente.sql
-- ════════════════════════════════════════════════════════════════════════════
-- Quitar TODA política de escritura. El navegador no escribe en ninguna tabla.
--
-- El barrido anterior se llevó las concedidas a PUBLIC. Quedaron las de
-- {authenticated}, que parecen inofensivas y no lo son: cubren a cualquier
-- jugador con sesión, que es precisamente quien tiene motivos para abusarlas.
--
-- ── La grave: profiles ──────────────────────────────────────────────────────
--   Usuario actualiza propio perfil   UPDATE  {authenticated}
--
-- RLS NO restringe por columna. Una política que deja actualizar la fila propia
-- deja actualizar TODAS sus columnas, no solo las que la app piensa exponer.
-- /api/perfil tiene lista blanca estricta — avatar_url, posicion, posiciones,
-- username — pero esa lista vive en el servidor. Escribiendo directo desde la
-- consola del navegador no corre:
--
--   update profiles set role = 'superadmin' where id = auth.uid()
--   update profiles set habilidad = 5.0, aprobado = true, baneado = false ...
--
-- Eso es escalada de privilegios, rating a gusto y saltarse un baneo.
--
-- ── La otra: inscripciones ──────────────────────────────────────────────────
--   Usuario se inscribe         INSERT  {authenticated}
--   Usuario cancela inscripción DELETE  {authenticated}
--
-- Toda la lógica de inscripción vive en /api/inscripciones: aprobado, no
-- baneado, ventana de apertura, cupos, y la regla de "sin uniforme siempre a
-- espera, sin excepciones". Un INSERT directo se salta las cinco — entra
-- confirmado sin uniforme y con el partido lleno. El DELETE directo se salta la
-- regla de que un confirmado no puede retirarse.
--
-- ── Por qué se pueden quitar todas ──────────────────────────────────────────
-- El navegador no escribe NADA: cero insert/update/delete/upsert y cero .rpc()
-- en los doce archivos que usan el cliente de navegador. Cada escritura de esta
-- app pasa por una ruta de API con la service key, que se salta RLS. Estas
-- políticas no habilitan ninguna función del producto; solo abren un camino
-- paralelo que evita todas las validaciones.
--
-- Las de SELECT no se tocan: de ahí vive la app.
-- Seguro de re-correr.
-- ════════════════════════════════════════════════════════════════════════════

SET lock_timeout = '5s';

DO $$
DECLARE
  r record;
  n int := 0;
BEGIN
  FOR r IN
    SELECT tablename, policyname, cmd
    FROM pg_policies
    WHERE schemaname = 'public'
      AND cmd <> 'SELECT'          -- ALL, INSERT, UPDATE, DELETE
    ORDER BY tablename, policyname
  LOOP
    RAISE NOTICE 'Quitando %.% (%)', r.tablename, r.policyname, r.cmd;
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
    n := n + 1;
  END LOOP;
  RAISE NOTICE 'Listo: % políticas de escritura quitadas.', n;
END $$;


-- ── Verificación ────────────────────────────────────────────────────────────

-- 1. Cero filas: no queda ninguna política de escritura.
SELECT tablename, policyname, cmd, roles
FROM pg_policies
WHERE schemaname = 'public' AND cmd <> 'SELECT';

-- 2. Las cinco tablas que el navegador lee deben conservar su SELECT.
--    Si alguna sale en 0, la app se rompe: avisa antes de seguir.
SELECT t.tabla, count(p.policyname) AS politicas_select
FROM (VALUES
  ('partidos'), ('inscripciones'), ('invitados'), ('profiles'), ('player_badges')
) AS t(tabla)
LEFT JOIN pg_policies p
  ON p.schemaname = 'public' AND p.tablename = t.tabla AND p.cmd = 'SELECT'
GROUP BY t.tabla
ORDER BY t.tabla;

-- 3. Estado final completo, para dejarlo registrado.
SELECT tablename, policyname, cmd, roles
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;


-- ▼▼▼ 20260917_quitar_politicas_public.sql
-- ════════════════════════════════════════════════════════════════════════════
-- Quitar TODAS las políticas concedidas a PUBLIC. Son catorce, y ninguna hace falta.
--
-- La auditoría destapó el mismo patrón en media base: políticas creadas desde
-- el dashboard, sin TO, que por defecto quedan concedidas a PUBLIC — el rol que
-- incluye a anon Y a cualquier jugador con sesión. Las peores:
--
--   partidos_insert / _update / _delete   {public}   crear, cambiar y BORRAR partidos
--   Admin full access on equipos          ALL {public}
--   Admin full access on equipo_jugadores ALL {public}
--   Jugador gestiona sus propias suscrip. ALL {public}
--
-- Las de equipos son las que más duelen, porque 20260903_rls_anon_lockdown.sql
-- se escribió justo para cerrarlas — su comentario dice "FOR ALL let a member
-- move themselves onto the winning team". Creó la versión de solo lectura, pero
-- borró la vieja POR NOMBRE, y estas dos se llamaban distinto. Las políticas se
-- combinan con OR: mientras la floja siguiera ahí, la nueva no servía de nada.
--
-- ── Por qué se pueden quitar las catorce ────────────────────────────────────
-- 1. El navegador NO ESCRIBE en ninguna tabla. Cero insert/update/delete/upsert
--    en los doce archivos que usan el cliente de navegador; todas las
--    escrituras pasan por rutas de API con la service key, que se salta RLS.
--    O sea: ninguna política de escritura de cliente cumple función.
--
-- 2. El navegador solo LEE cinco tablas — partidos, inscripciones, invitados,
--    profiles, player_badges — y las cinco conservan su política SELECT para
--    {authenticated}. equipos y equipo_jugadores no se leen desde el navegador:
--    el panel de equipos va por /api/equipos.
--
-- 3. Cada política {public} de esta base tiene ya su equivalente
--    {authenticated}. Se van las flojas y queda la estricta, en las catorce.
--
-- No se borran por nombre: por nombre es como sobrevivieron hasta hoy.
-- Seguro de re-correr.
-- ════════════════════════════════════════════════════════════════════════════

SET lock_timeout = '5s';

DO $$
DECLARE
  r record;
  n int := 0;
BEGIN
  FOR r IN
    SELECT tablename, policyname, cmd
    FROM pg_policies
    WHERE schemaname = 'public'
      AND roles && ARRAY['public', 'anon']::name[]
    ORDER BY tablename, policyname
  LOOP
    RAISE NOTICE 'Quitando %.% (%)', r.tablename, r.policyname, r.cmd;
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
    n := n + 1;
  END LOOP;
  RAISE NOTICE 'Listo: % políticas quitadas.', n;
END $$;


-- ── Verificación ────────────────────────────────────────────────────────────

-- 1. Cero filas: ya no queda nada concedido a PUBLIC.
SELECT tablename, policyname, cmd, roles
FROM pg_policies
WHERE schemaname = 'public'
  AND roles && ARRAY['public', 'anon']::name[];

-- 2. Las cinco tablas que el navegador lee deben conservar su SELECT para
--    authenticated. Si alguna sale sin política, la app se rompe: avisa.
SELECT t.tabla,
       count(p.policyname) FILTER (WHERE p.cmd IN ('SELECT', 'ALL')) AS politicas_lectura
FROM (VALUES
  ('partidos'), ('inscripciones'), ('invitados'), ('profiles'), ('player_badges')
) AS t(tabla)
LEFT JOIN pg_policies p
  ON p.schemaname = 'public' AND p.tablename = t.tabla
GROUP BY t.tabla
ORDER BY t.tabla;

-- 3. Ninguna tabla puede quedarse sin RLS.
SELECT c.relname AS tabla_sin_rls
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity
ORDER BY 1;


-- ▼▼▼ 20260917_reconocimientos_revocados.sql
-- ════════════════════════════════════════════════════════════════════════════
-- Reconocimientos: quitar uno y que se quede quitado.
--
-- Los badges se recalculan enteros cada vez que se cuenta la votación
-- (tallyAndAssign borra los del partido y los vuelve a insertar). Ese re-conteo
-- corre desde tres lados: el cierre manual del admin, el auto-cierre cuando
-- vota el último jugador, y el cron. Sin esta tabla, un reconocimiento que el
-- admin quita por "lo votaron de chiste" reaparece en el siguiente conteo.
--
-- Una fila aquí es una veto permanente: el conteo salta a ese jugador en esa
-- categoría de ese partido. Reabrir la votación limpia los vetos del partido,
-- porque reabrir ya es empezar de cero (borra todos los badges del partido).
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.badges_revocados (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id      uuid        NOT NULL REFERENCES public.clubs(id),
  partido_id   uuid        NOT NULL REFERENCES public.partidos ON DELETE CASCADE,
  player_id    uuid        NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
  badge_id     text        NOT NULL,
  motivo       text,
  revocado_por uuid        REFERENCES public.profiles(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT badges_revocados_unique UNIQUE (partido_id, player_id, badge_id)
);

ALTER TABLE public.badges_revocados ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_badges_revocados_partido
  ON public.badges_revocados(partido_id);

-- Solo lectura desde el cliente y solo del propio club; escribe únicamente la
-- API con la service key. Misma forma que votos_reconocimiento y
-- equipo_jugadores: un FOR ALL dejaría a un miembro revocarle el badge a otro.
DROP POLICY IF EXISTS "Club members leen revocados" ON public.badges_revocados;
CREATE POLICY "Club members leen revocados"
  ON public.badges_revocados FOR SELECT TO authenticated
  USING (club_id = (SELECT club_id FROM public.profiles WHERE id = auth.uid()));

-- Verificar con la llave anon y sin sesión: debe devolver 0 filas.


-- ▼▼▼ 20260917_registro_sin_metadata_del_cliente.sql
-- ════════════════════════════════════════════════════════════════════════════
-- El registro dejaba que el cliente eligiera su IP y su club.
--
-- La página de registro mandaba ip_registro y club_id dentro del metadata de
-- signUp, y handle_new_user() los copiaba al perfil tal cual. Los dos venían
-- del navegador, así que los dos se podían inventar:
--
--   ip_registro → la regla de "una cuenta por IP" se salta mandando una IP
--                 falsa: la siguiente cuenta desde la IP real no encuentra
--                 nada guardado con esa IP y pasa.
--   club_id     → con un uuid ajeno la cuenta nace dentro de otro club.
--
-- El trigger ya no lee ninguno de los dos. El perfil nace sin IP y en el club
-- por defecto; /api/auth/stamp-registro los sella después, con la IP que ve el
-- servidor en las cabeceras del proxy y el club que resolvió el middleware por
-- el dominio. Ese endpoint solo escribe sobre el usuario de la sesión y solo
-- mientras ip_registro siga NULL, así que no se puede re-sellar ni sellar a otro.
--
-- El username se sigue leyendo del metadata a propósito: el jugador lo elige,
-- ya se valida contra profiles antes del signUp, y no da ningún privilegio.
-- ════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (
    id,
    email,
    username,
    ip_registro,
    club_id,
    role,
    aprobado
  ) VALUES (
    new.id,
    new.email,
    COALESCE(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    NULL,                                          -- la sella el servidor
    'a0000000-0000-0000-0000-000000000001'::uuid,  -- idem, según el dominio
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


-- ▼▼▼ 20260917_storage_limpiar_duplicadas.sql
-- ════════════════════════════════════════════════════════════════════════════
-- Storage: quitar las políticas viejas del dashboard que duplican a las mbafc_.
--
-- El listado anónimo quedó cerrado (2026-09-17: ninguna política SELECT llega a
-- anon ni a public). Pero al revisar quedaron seis políticas de escritura donde
-- deberían ir tres, en dos generaciones:
--
--   avatars INSERT → "Users can upload own avatar"  {authenticated}
--                    "Users upload own avatar"      {public}      ← llega a anon
--                    mbafc_avatars_insert_propio    {authenticated}
--   avatars UPDATE → "Users can update own avatar"  {authenticated}
--                    "Users update own avatar"      {public}      ← llega a anon
--                    mbafc_avatars_update_propio    {authenticated}
--
-- Las políticas RLS se combinan con OR: manda la más floja, no la más estricta.
-- Mientras exista una versión concedida a PUBLIC, lo único que separa a un
-- anónimo del bucket es la expresión de ESA política, no la nuestra. Si su
-- WITH CHECK compara contra auth.uid() el anónimo no pasa (auth.uid() es NULL);
-- si es solo bucket_id = 'avatars', cualquiera sube archivos sin sesión. Que la
-- respuesta dependa de una política que nadie escribió en este repo es
-- exactamente cómo sobrevivió el listado anónimo hasta ahora.
--
-- Las mbafc_ ya cubren todo lo que la app hace de verdad:
--   · perfil sube a `${auth.uid()}/avatar.png` con upsert → insert + update propios
--   · las fotos de partido las sube /api/admin/foto con la service key, que se
--     salta RLS por completo → ninguna política de cliente hace falta
--
-- Por eso "Admins can upload match photos" también sale: no la usa nadie.
-- Las de bug screenshots se quedan — son de otro bucket, solo authenticated, y
-- no hay una línea en este repo que lo toque, así que no sé qué las consume.
-- Seguro de re-correr.
-- ════════════════════════════════════════════════════════════════════════════

DROP POLICY IF EXISTS "Users upload own avatar"     ON storage.objects;
DROP POLICY IF EXISTS "Users can upload own avatar" ON storage.objects;
DROP POLICY IF EXISTS "Users update own avatar"     ON storage.objects;
DROP POLICY IF EXISTS "Users can update own avatar" ON storage.objects;
DROP POLICY IF EXISTS "Admins can upload match photos" ON storage.objects;

-- Red de seguridad: si el dashboard vuelve a crear algo concedido a public/anon
-- sobre estos buckets, cae aquí. Solo toca avatars y match-photos, así que las
-- de bug screenshots no se ven afectadas.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname NOT LIKE 'mbafc_%'
      AND roles && ARRAY['public', 'anon']::name[]
      AND (qual ILIKE '%avatars%' OR qual ILIKE '%match-photos%'
           OR with_check ILIKE '%avatars%' OR with_check ILIKE '%match-photos%')
  LOOP
    RAISE NOTICE 'Quitando política abierta a anon: %', r.policyname;
    EXECUTE format('DROP POLICY %I ON storage.objects', r.policyname);
  END LOOP;
END $$;

-- Debe quedar exactamente esto sobre avatars y match-photos:
--   mbafc_avatars_insert_propio     INSERT  {authenticated}
--   mbafc_avatars_update_propio     UPDATE  {authenticated}
--   mbafc_avatars_delete_propio     DELETE  {authenticated}
--   mbafc_avatars_list_autenticados SELECT  {authenticated}
--   mbafc_fotos_list_autenticados   SELECT  {authenticated}
SELECT policyname, cmd, roles
FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects'
ORDER BY cmd, policyname;


-- ▼▼▼ 20260917_thumbs_sin_politicas.sql
-- ════════════════════════════════════════════════════════════════════════════
-- player_thumbs: cero políticas. Los pulgares son anónimos o no lo son.
--
-- Quedaba `thumbs club read` (SELECT, {authenticated}): cualquier jugador con
-- sesión podía leer la tabla completa, y la tabla trae votante_id Y votado_id.
-- O sea, quién le puso pulgar abajo a quién, en todos los partidos, con abrir la
-- consola del navegador. La pantalla de evaluación dice "Anónimo y opcional".
--
-- Es el mismo agujero que se cerró en votos_reconocimiento
-- (20260917_votos_sin_politicas.sql). Se quedó pendiente a propósito para no
-- estrenar otra migración de RLS el mismo día del despliegue.
--
-- Ahora importa más que antes: hasta el 2026-09-17 los pulgares se guardaban y
-- no los leía nadie, así que filtrar la tabla no cambiaba el rating de nadie.
-- Desde que alimentan el rating, saber quién te bajó el puntaje es justo lo que
-- el anonimato tenía que evitar.
--
-- No hace falta ninguna política: las dos únicas lecturas de esta tabla están en
-- api/evaluaciones y lib/rating, y las dos usan la service key, que se salta RLS.
-- Se borra por barrido, no por nombre — por nombre es como sobrevivieron las
-- otras tres veces.
-- ════════════════════════════════════════════════════════════════════════════

SET lock_timeout = '5s';

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'player_thumbs'
  LOOP
    RAISE NOTICE 'Quitando política sobre player_thumbs: %', r.policyname;
    EXECUTE format('DROP POLICY %I ON public.player_thumbs', r.policyname);
  END LOOP;
END $$;

-- Sin políticas Y sin RLS la tabla quedaría abierta de par en par.
ALTER TABLE public.player_thumbs ENABLE ROW LEVEL SECURITY;

-- Debe devolver 0 filas.
SELECT policyname, cmd, roles
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'player_thumbs';

-- Y con una sesión de jugador normal (no service key), esto debe dar 0:
--   SELECT count(*) FROM public.player_thumbs;


-- ▼▼▼ 20260917_votos_sin_politicas.sql
-- ════════════════════════════════════════════════════════════════════════════
-- votos_reconocimiento: cero políticas. Solo la API, con la service key.
--
-- La migración anterior quitó las dos políticas que el repo conocía por nombre
-- ("Club members leen votos", "Club members votan") y quedaron tres que nunca
-- estuvieron escritas aquí, creadas desde el dashboard, las tres a {public}
-- (que incluye anon):
--
--   Admin full access on votos        ALL     {public}
--   Players can insert own votes      INSERT  {public}
--   Players can read own votes sent   SELECT  {public}
--
-- La de INSERT es la grave. Toda la validación de un voto vive en
-- /api/evaluaciones: que quien vota sea participante confirmado, que la
-- votación esté abierta, que no se vote a sí mismo, que el votado esté en el
-- partido, que la categoría exista, una respuesta por categoría. Con una
-- política de INSERT desde el cliente, nada de eso corre: un jugador escribe
-- directo en la tabla y se salta las seis. Y los votos dan reconocimientos, que
-- mueven el rating.
--
-- El UNIQUE (partido_id, votante_id, categoria) limita el daño a un voto por
-- categoría, pero no impide votarse a sí mismo, votar en un partido que no se
-- jugó, ni votar con la votación cerrada.
--
-- Ninguna de las tres hace falta: las siete lecturas/escrituras de esta tabla
-- salen de /api/evaluaciones con la service key, que se salta RLS. Con RLS
-- activo y sin políticas, la tabla queda cerrada a todo lo que no sea la API.
--
-- Se borran por barrido y no por nombre, que es justo el error que hizo falta
-- corregir dos veces: lo que no está en el repo no se puede quitar por nombre.
-- ════════════════════════════════════════════════════════════════════════════

SET lock_timeout = '5s';

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'votos_reconocimiento'
  LOOP
    RAISE NOTICE 'Quitando política sobre votos_reconocimiento: %', r.policyname;
    EXECUTE format('DROP POLICY %I ON public.votos_reconocimiento', r.policyname);
  END LOOP;
END $$;

-- RLS tiene que seguir encendido: sin políticas Y sin RLS, la tabla queda
-- abierta de par en par.
ALTER TABLE public.votos_reconocimiento ENABLE ROW LEVEL SECURITY;

-- Debe devolver 0 filas.
SELECT policyname, cmd, roles
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'votos_reconocimiento';


-- ▼▼▼ 20260919_recordatorio_votar.sql
-- ════════════════════════════════════════════════════════════════════════════
-- Recordatorio de votación: "te faltan tus votos, tienes hasta esta noche".
--
-- La ventana de votación es más corta de lo que parece. Las evaluaciones abren
-- al cerrar el partido (~1 h después del pito) y el cron las cierra cuando la
-- fecha del partido queda dos días atrás — o sea en el primer tic de las 00:00
-- del día D+2. Para un partido del martes: abren martes ~8 PM y cierran jueves
-- a medianoche. En la práctica se vota "hasta que se acabe el miércoles", y eso
-- no está escrito en ninguna parte ni se ve en la app.
--
-- El recordatorio sale a las 7 PM del día siguiente al partido, solo a los
-- confirmados que todavía no han entregado su evaluación.
--
-- La bandera existe porque el cron corre cada minuto: sin ella el aviso saldría
-- una vez por minuto durante toda la noche. Mismo patrón que
-- notif_apertura_sent, notif_cupos_sent y notif_dia_antes_sent.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.partidos
  ADD COLUMN IF NOT EXISTS notif_votar_sent boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.partidos.notif_votar_sent IS
  'El recordatorio de votación de este partido ya salió. Evita que el cron, que corre cada minuto, lo repita.';

-- Los partidos que ya pasaron no deben recibir el recordatorio de forma
-- retroactiva cuando esto se despliegue.
UPDATE public.partidos
SET notif_votar_sent = true
WHERE fecha < (now() AT TIME ZONE 'America/Bogota')::date;

-- Comprobar: la columna existe y el histórico queda marcado.
SELECT count(*) FILTER (WHERE notif_votar_sent) AS ya_marcados,
       count(*)                                  AS total
FROM public.partidos;


-- ▼▼▼ 20261112_fondo_movimientos.sql
-- ════════════════════════════════════════════════════════════════════════════
-- Fondo MBA: libro de movimientos
--
-- Hasta acá el fondo no existía en la base. La pestaña 💰 mostraba una cuenta
-- TEÓRICA (1.000 por persona y por partido, derivada de las inscripciones) y no
-- había forma de registrar nada: ni lo que de verdad se recogió, ni un gasto.
-- La plata real se lleva a mano en un mensaje de WhatsApp.
--
-- Esta tabla es ese mensaje, pero con saldo. Un solo libro, con el signo dentro
-- del monto, para que el saldo sea un SUM(monto) y no haya que recordar qué
-- signo le toca a cada tipo. Un CHECK ata el signo al tipo, así que la base no
-- deja guardar un gasto en positivo.
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.fondo_movimientos (
  id           uuid        PRIMARY KEY DEFAULT uuid_generate_v4(),
  club_id      uuid        NOT NULL REFERENCES public.clubs(id),
  fecha        date        NOT NULL,
  tipo         text        NOT NULL
                           CHECK (tipo IN ('aporte','gasto','ajuste','sin_recoger','pendiente')),
  monto        integer     NOT NULL,
  partido_id   uuid        REFERENCES public.partidos(id) ON DELETE SET NULL,
  encargado_id uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  concepto     text,
  created_by   uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),

  -- Los cinco tipos y su signo:
  --   aporte       > 0   se recogió y entró ("OCTUBRE 27 = 14.000")
  --   gasto        < 0   salió plata del fondo
  --   ajuste      <> 0   cuadre contra el saldo real de la cuenta Nu
  --   sin_recoger   0    ese partido no aportó, con el motivo en `concepto`
  --   pendiente     0    alguien la tiene y no la ha entregado ("Montes ?")
  --
  -- sin_recoger y pendiente valen 0 a propósito: dejan constancia de que el
  -- partido ya se revisó, sin inventarle un monto, y no ensucian el SUM.
  CONSTRAINT fondo_signo CHECK (
       (tipo = 'aporte' AND monto >  0)
    OR (tipo = 'gasto'  AND monto <  0)
    OR (tipo = 'ajuste' AND monto <> 0)
    OR (tipo IN ('sin_recoger','pendiente') AND monto = 0)
  ),

  -- Un 'sin_recoger' o un 'pendiente' sin partido no dice nada: son estados DE
  -- un partido. Un 'aporte' sí puede no tener partido (los del 5 y 8 de mayo de
  -- 2026 son anteriores al primer partido que hay en la base, y la plata entró
  -- igual), y un gasto o un ajuste nunca lo tienen.
  CONSTRAINT fondo_partido_requerido CHECK (
    tipo NOT IN ('sin_recoger','pendiente') OR partido_id IS NOT NULL
  )
);

-- RLS activo y CERO políticas, igual que `player_thumbs` y `votos_reconocimiento`.
-- El navegador no lee ni escribe esta tabla: todo pasa por api/admin con la
-- service key, que se salta RLS. Una política de lectura para {authenticated}
-- publicaría la plata del club a cualquier jugador con sesión, y una de
-- escritura abriría un camino paralelo que evita las validaciones del API.
-- Ver el invariante de RLS en HANDOFF.md §3.
ALTER TABLE public.fondo_movimientos ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_fondo_club_fecha
  ON public.fondo_movimientos(club_id, fecha);

-- Un solo renglón de fondo por partido. Es lo que hace idempotente la carga de
-- la historia y lo que impide contar dos veces la plata de un mismo partido.
-- Los gastos y los ajustes no llevan partido, así que no los toca.
CREATE UNIQUE INDEX IF NOT EXISTS idx_fondo_un_renglon_por_partido
  ON public.fondo_movimientos(partido_id)
  WHERE partido_id IS NOT NULL AND tipo IN ('aporte','sin_recoger','pendiente');

-- ── Verificación ────────────────────────────────────────────────────────────
-- Debe dar 0 filas (tabla recién creada) y rowsecurity = true.
SELECT (SELECT count(*) FROM public.fondo_movimientos) AS filas,
       (SELECT rowsecurity FROM pg_tables
         WHERE schemaname = 'public' AND tablename = 'fondo_movimientos') AS rls,
       (SELECT count(*) FROM pg_policies
         WHERE schemaname = 'public' AND tablename = 'fondo_movimientos') AS politicas;


-- ▼▼▼ Lo que producción tiene y ningún archivo del repo creaba
ALTER TABLE public.partidos ADD COLUMN IF NOT EXISTS notif_pre_apertura_sent boolean NOT NULL DEFAULT false;
ALTER TABLE public.profiles
  ALTER COLUMN fecha_liberacion TYPE timestamptz USING fecha_liberacion::timestamptz,
  ALTER COLUMN posicion SET DEFAULT 'cualquiera',
  ALTER COLUMN posicion SET NOT NULL;
ALTER TABLE public.push_subscriptions ALTER COLUMN created_at SET NOT NULL;
CREATE TABLE IF NOT EXISTS public.notif_digest (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.clubs(id),
  evento text NOT NULL,
  mensaje text NOT NULL,
  enviado boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.notif_digest ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.incrementar_posiciones_espera(p_partido_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.inscripciones SET posicion_espera = posicion_espera + 1
  WHERE partido_id = p_partido_id AND estado = 'espera';
END;
$$;

-- ▼▼▼ Permisos: los proyectos nuevos de Supabase pueden no darlos solos
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;  -- RLS decide las filas

-- ▼▼▼ 20261223_rpc_solo_servidor.sql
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

-- ▼▼▼ 20261226_perfil_por_club.sql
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


-- ▼▼▼ 20261227_perfil_por_club_cierre.sql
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

-- ══ 20261229_quitar_balanceador.sql ══════════════════════════════════════════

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

-- ─── 20261230_formacion.sql ───
-- Formación y puesto de cada jugador en los equipos.
--
-- ORDEN: PRIMERO este SQL, DESPUÉS el código (el código nuevo pide las columnas).
-- El código viejo no las mira, así que correrlo antes no daña nada.
-- Se puede correr dos veces sin problema.

ALTER TABLE public.equipos
  -- '2-3-1': líneas de atrás hacia adelante, sin contar al arquero.
  ADD COLUMN IF NOT EXISTS formacion  text,
  -- Jugadores e invitados en orden: arquero, líneas y banca.
  ADD COLUMN IF NOT EXISTS alineacion uuid[];

-- Esperado: 2
SELECT count(*) AS columnas FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'equipos' AND column_name IN ('formacion', 'alineacion');

-- ─── 20261231_permisos.sql ───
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


-- ─── 20270102_camiseta_por_partido.sql ───
-- Partidos donde cada quien lleva su camiseta (un potrero sin petos).
--
-- ORDEN: PRIMERO este SQL, DESPUÉS el código (el código nuevo pide la columna).
-- El código viejo no la mira. Se puede correr dos veces sin problema.

ALTER TABLE public.partidos
  ADD COLUMN IF NOT EXISTS camiseta_propia boolean NOT NULL DEFAULT false;

-- Esperado: 1 · true
SELECT
  (SELECT count(*) FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'partidos' AND column_name = 'camiseta_propia') AS columna,
  has_column_privilege('authenticated', 'public.partidos', 'camiseta_propia', 'SELECT')             AS la_lee_la_app;


-- ─── 20270103_goles.sql ───
-- Goles por jugador. Solo la lee y la escribe el servidor.
--
-- ORDEN: PRIMERO este SQL, DESPUÉS el código. El código viejo no la mira.
-- Se puede correr dos veces sin problema.

CREATE TABLE IF NOT EXISTS public.goles (
  partido_id uuid     NOT NULL REFERENCES public.partidos ON DELETE CASCADE,
  player_id  uuid     NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
  club_id    uuid     NOT NULL REFERENCES public.clubs(id),
  goles      smallint NOT NULL CHECK (goles BETWEEN 1 AND 99),
  PRIMARY KEY (partido_id, player_id)
);
CREATE INDEX IF NOT EXISTS goles_club_idx   ON public.goles (club_id);
CREATE INDEX IF NOT EXISTS goles_player_idx ON public.goles (player_id);

ALTER TABLE public.goles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.goles FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.goles TO service_role;

-- Esperado: true · false
SELECT
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.goles'::regclass) AS protegida,
  has_table_privilege('authenticated', 'public.goles', 'SELECT')             AS la_lee_el_navegador;


-- ─── 20270104_colores_numeros_asistencias.sql ───
-- Equipos y colores de cada partido (dos, o de 3 a 6 en un minitorneo), número de
-- camiseta, asistencias, "goles listos" y cuándo abrió la votación.
--
-- ORDEN: PRIMERO este SQL, DESPUÉS el código (el código nuevo pide las columnas).
-- El código viejo no las mira. Se puede correr dos veces sin problema.

BEGIN;
SET LOCAL lock_timeout = '3s';

ALTER TABLE public.partidos
  -- Un color por equipo, en orden (A, B, C…): su largo dice cuántos equipos hay.
  ADD COLUMN IF NOT EXISTS colores        text[]      NOT NULL DEFAULT '{blanco,negro}',
  -- Puntos de un minitorneo, en el mismo orden. Reemplaza a puntos_blanco/negro/morado.
  ADD COLUMN IF NOT EXISTS puntos         integer[],
  -- Un admin ya anotó goles y asistencias (aunque nadie recuerde de quién fueron).
  ADD COLUMN IF NOT EXISTS goles_listos   boolean     NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS votacion_desde timestamptz;
ALTER TABLE public.partidos DROP CONSTRAINT IF EXISTS partidos_colores_check;
ALTER TABLE public.partidos ADD CONSTRAINT partidos_colores_check CHECK (
  cardinality(colores) BETWEEN 2 AND 6
  AND array_position(colores, NULL) IS NULL
  AND colores <@ ARRAY['blanco','negro','morado','rojo','azul','amarillo','verde','naranja','gris']);

-- Los minitorneos que ya existen eran siempre de tres.
UPDATE public.partidos SET colores = '{blanco,negro,morado}' WHERE tipo = 'minitorneo' AND cardinality(colores) = 2;
UPDATE public.partidos SET puntos = ARRAY[puntos_blanco, puntos_negro, puntos_morado]
  WHERE tipo = 'minitorneo' AND puntos IS NULL
    AND puntos_blanco IS NOT NULL AND puntos_negro IS NOT NULL AND puntos_morado IS NOT NULL;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS numero smallint;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_numero_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_numero_check CHECK (numero BETWEEN 0 AND 99);
GRANT SELECT (numero) ON public.profiles TO authenticated;

ALTER TABLE public.goles ADD COLUMN IF NOT EXISTS asistencias smallint NOT NULL DEFAULT 0;
ALTER TABLE public.goles DROP CONSTRAINT IF EXISTS goles_goles_check;
ALTER TABLE public.goles DROP CONSTRAINT IF EXISTS goles_validos_check;
ALTER TABLE public.goles ADD CONSTRAINT goles_validos_check CHECK (
  goles BETWEEN 0 AND 99 AND asistencias BETWEEN 0 AND 99 AND goles + asistencias > 0);

-- Donde ya había goles anotados, están listos.
UPDATE public.partidos p SET goles_listos = true
  WHERE NOT goles_listos AND EXISTS (SELECT 1 FROM public.goles g WHERE g.partido_id = p.id);

COMMIT;

-- Esperado: 4 · true · 1 · 0
SELECT
  (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'partidos'
     AND column_name IN ('colores', 'puntos', 'goles_listos', 'votacion_desde'))            AS columnas_partido,
  has_column_privilege('authenticated', 'public.profiles', 'numero', 'SELECT')              AS se_lee_el_numero,
  (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public'
     AND table_name = 'goles' AND column_name = 'asistencias')                              AS asistencias,
  (SELECT count(*) FROM public.partidos WHERE tipo = 'minitorneo' AND cardinality(colores) < 3) AS minitorneos_sin_colores;

-- ─── de 20270105_temporada_2027.sql: una base nueva ya nace con el puntaje de 2027 ───
ALTER TABLE public.profiles ALTER COLUMN habilidad SET DEFAULT 2.5;

-- ── 20270106_espera_atomica.sql ───────────────────────────────────────────────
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

