-- ── Player knowledge base (seeded from ChatGPT context) ──────────────────
create table if not exists player_knowledge (
  id           uuid primary key default gen_random_uuid(),
  username     text unique not null,
  skill_override text,         -- 'high' | 'medium' | 'unknown'
  roles        text[] default '{}',
  traits       text[] default '{}',
  notes        text   default '',
  updated_at   timestamptz default now()
);

-- RLS: readable by any authenticated user, writable only by service role
alter table player_knowledge enable row level security;
create policy "authenticated read player_knowledge"
  on player_knowledge for select
  using (auth.role() = 'authenticated');

-- ── Balancer feedback loop ─────────────────────────────────────────────────
create table if not exists balancer_feedback (
  id         uuid primary key default gen_random_uuid(),
  feedback   text not null,
  admin_id   uuid references profiles(id) on delete set null,
  created_at timestamptz default now()
);

alter table balancer_feedback enable row level security;
create policy "authenticated read balancer_feedback"
  on balancer_feedback for select
  using (auth.role() = 'authenticated');

-- ── Seed: 33 players from ChatGPT knowledge base ──────────────────────────
-- Datos iniciales quitados: hablaban de personas reales y este repo es público.
