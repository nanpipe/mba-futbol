// ── "Detrás de la app": las métricas del desarrollo, para el Wrapped ────────
//
// Salen del historial de git de `main`, que es lo que se publica solo en
// Vercel. Van escritas a mano y NO se calculan al compilar porque Vercel clona
// el repo recortado (sin historia) y los números saldrían mal.
//
// Para actualizarlas (con el clon completo: `git fetch --unshallow`):
//   git log origin/main --since=2026-01-01 --oneline | wc -l                                  → cambios
//   git log origin/main --since=2026-01-01 --oneline -i --grep='Co-Authored-By: Claude' | wc -l → con Claude
//   git log origin/main --since=2026-01-01 --format=%ad --date=short | sort -u | wc -l        → días
//   git log origin/main --first-parent --since=2026-01-01 --shortstat --format='' | awk '{a+=$4;d+=$6} END{print a,d}'
//   git log origin/main --since=2026-01-01 --format=%ad --date=format:%H | sort | uniq -c | sort -rn | head -1
//   git log origin/main --since=2026-01-01 --format=%ad --date=format:%H | awk '$1<5' | wc -l → madrugadas
//   ls supabase/migrations | grep -c '^2026'                                                 → migraciones

export const DEV = {
  /** Primer commit (`init: MBA Fútbol Club`). Desde ahí cuenta el reloj "en el aire". */
  desde: '2026-03-23T17:16:37-05:00',
  corteAl: '9 de diciembre',
  cambios: 350,
  conClaude: 270,
  dias: 62,
  lineasMas: 49310,
  lineasMenos: 13153,
  migraciones: 32,
  horaFavorita: 22,
  cambiosHoraFavorita: 38,
  madrugadas: 35,   // cambios entre medianoche y las 5 AM
} as const

/** Nequi del desarrollador, para la chela. Lo puso él mismo en la app en mayo. */
export const NEQUI_DESARROLLADOR = '318 810 9368'
export const VALOR_CHELA = 5000
