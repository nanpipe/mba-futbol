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
