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
