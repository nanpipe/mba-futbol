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
