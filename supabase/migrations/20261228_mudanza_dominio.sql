-- ════════════════════════════════════════════════════════════════════════════
-- Mudanza de mba-futbol.vercel.app a futbolmba.com.
-- Correr en el SQL editor de Supabase DESPUÉS de publicar y de comprobar que
-- https://futbolmba.com responde. Se puede correr más de una vez.
-- El editor solo muestra el resultado de la última consulta: seleccionar cada
-- parte por separado y darle Run.
-- ════════════════════════════════════════════════════════════════════════════

-- ── PARTE 1: suscripciones push del origen viejo ────────────────────────────
-- Harían llegar avisos duplicados o a una app que ya no existe. La tabla no
-- guarda el origen y alguien ya pudo suscribirse en futbolmba.com, así que se
-- separan por fecha:
--   1. Poner en `corte` el momento en que se publicó la mudanza.
--   2. Correr con borrar = false y revisar los conteos.
--   3. Cambiar a borrar = true y correr otra vez.
WITH ajuste AS (
  SELECT
    NULL::timestamptz AS corte,   -- <<<<<  CONFIRMAR, ej: '2026-12-28 15:00-05'
    false             AS borrar   -- <<<<<  true solo después de revisar
),
borradas AS (
  DELETE FROM public.push_subscriptions p
  USING ajuste a
  WHERE a.borrar AND p.created_at < a.corte
  RETURNING 1
)
-- Los conteos son de ANTES de borrar (misma foto de la base).
SELECT
  a.corte,
  a.borrar,
  count(p.id)                                        AS total,
  count(p.id) FILTER (WHERE p.created_at < a.corte)  AS anteriores_al_corte,
  count(p.id) FILTER (WHERE p.created_at >= a.corte) AS posteriores_se_quedan,
  (SELECT count(*) FROM borradas)                    AS borradas
FROM ajuste a
LEFT JOIN public.push_subscriptions p ON true
GROUP BY a.corte, a.borrar;

-- ── PARTE 2: pg_cron apunta al dominio nuevo ────────────────────────────────
-- Cambia solo la dirección dentro de cada job; el secreto que llevan no se
-- escribe ni se muestra. NUNCA hacer SELECT de la columna command.
SELECT cron.alter_job(
  job_id  := jobid,
  command := replace(command, 'https://mba-futbol.vercel.app', 'https://futbolmba.com')
)
FROM cron.job
WHERE command LIKE '%https://mba-futbol.vercel.app%';

SELECT jobname, command LIKE '%https://futbolmba.com/%' AS apunta_a_futbolmba
FROM cron.job
ORDER BY jobname;
