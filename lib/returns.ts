import { AnnualReturns, Fund } from './types';

/* ── Rentabilidad por año natural ─────────────────────────────────────────
   Cada fondo guarda en `annual` el % de cada año (lo calcula
   /api/market/annual con los cierres del 31/12, o se escribe a mano).

   La cartera de un año es la media de sus fondos ponderada por lo que vale
   cada uno HOY: responde a "¿cómo le fue a la cartera que tengo ahora?".
   No recoge compras ni ventas de mitad de año, por eso se presenta como
   aproximada. Los fondos sin dato ese año no cuentan, y `coverage` dice qué
   parte del valor sí lo tiene. */

export const thisYear = () => String(new Date().getFullYear());

export function portfolioYear(funds: Fund[], year: string) {
  const total = funds.reduce((s, f) => s + (f.m || 0), 0);
  const withData = funds.filter(f => f.annual?.[year] != null && f.m > 0);
  const covered = withData.reduce((s, f) => s + f.m, 0);
  if (!covered) return null;
  const pct = withData.reduce((s, f) => s + f.m * f.annual![year], 0) / covered;
  return { pct, coverage: total ? covered / total : 0 };
}

/* Euros ganados en lo que va de año por los fondos de hoy:
   si hoy vale m y en el año ha hecho un y %, a 1 de enero valía m / (1 + y) */
export function ytdEuros(funds: Fund[], year = thisYear()) {
  return funds.reduce((s, f) => {
    const y = f.annual?.[year];
    return y == null || !f.m ? s : s + f.m - f.m / (1 + y / 100);
  }, 0);
}

/* Todos los años que tienen dato en algún fondo, ordenados */
export const yearsWithData = (funds: Fund[]) =>
  [...new Set(funds.flatMap(f => Object.keys(f.annual ?? {})))].sort();

/* Mezcla lo que devuelve /api/market/annual en un fondo. Si Yahoo no da nada,
   el fondo se queda como estaba (así no se pierden los datos escritos a mano) */
export function applyAnnual<T extends Fund>(fund: T, r: AnnualReturns | undefined): T {
  if (!r || !Object.keys(r.years).length) return fund;
  const out: T = { ...fund, annual: r.years, annualSource: 'yahoo' };
  if (r.asOf) out.annualAsOf = r.asOf;   // Firestore no admite undefined
  return out;
}
