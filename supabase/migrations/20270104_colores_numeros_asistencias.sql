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
