import { NextRequest, NextResponse } from 'next/server';
import { AnnualReturns } from '@/lib/types';
import { findYahooTicker, hasPublicPrice, YAHOO_HEADERS } from '@/lib/tickers';

/* ── Rentabilidad de cada año natural (botón ⟳ Precios) ──
   Para cada fondo baja de Yahoo el histórico diario de 10 años y se queda con
   el último cierre de cada año. El % de un año es:

       cierre del 31/12 de ese año ÷ cierre del 31/12 del año anterior − 1

   y el del año en curso compara el precio de hoy con el cierre del 31/12
   pasado. El primer año con datos no sale: estaría incompleto.
   Diario y no mensual porque las velas mensuales de Yahoo llevan fecha del
   día 1 en hora UTC y se confunden de mes. Se usa el cierre ajustado cuando
   existe, para que un dividendo repartido no parezca una caída. */

interface YahooChart {
  timestamp?: number[];
  meta?: { gmtoffset?: number; regularMarketPrice?: number; regularMarketTime?: number };
  indicators?: { quote?: { close?: (number | null)[] }[]; adjclose?: { adjclose?: (number | null)[] }[] };
}

async function yearEndCloses(ticker: string) {
  const res = await fetch(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=10y`,
    { headers: YAHOO_HEADERS, next: { revalidate: 21600 } }
  );
  const r: YahooChart | undefined = (await res.json())?.chart?.result?.[0];
  if (!r?.timestamp?.length) return null;

  const offset = r.meta?.gmtoffset ?? 0;   // la fecha del mercado, no la UTC
  const closes = r.indicators?.adjclose?.[0]?.adjclose ?? r.indicators?.quote?.[0]?.close ?? [];

  const last = new Map<number, number>();  // año → último cierre de ese año
  r.timestamp.forEach((ts, i) => {
    const c = closes[i];
    if (c == null || !(c > 0)) return;
    last.set(new Date((ts + offset) * 1000).getUTCFullYear(), c);
  });
  const lastTs = r.timestamp[r.timestamp.length - 1];
  return { last, asOf: new Date((lastTs + offset) * 1000).toISOString().split('T')[0] };
}

export async function POST(req: NextRequest) {
  const { funds } = await req.json() as { funds: { isin: string; type: string }[] };

  const results: AnnualReturns[] = await Promise.all(funds.map(async ({ isin, type }): Promise<AnnualReturns> => {
    if (!hasPublicPrice(isin, type)) return { isin, years: {}, note: 'sin precio público' };
    try {
      const ticker = await findYahooTicker(isin);
      if (!ticker) return { isin, years: {}, note: 'no encontrado en Yahoo' };
      const data = await yearEndCloses(ticker);
      if (!data) return { isin, years: {}, note: `sin histórico en Yahoo (${ticker})` };

      const years: Record<string, number> = {};
      const ys = [...data.last.keys()].sort();
      for (const y of ys) {
        const prev = data.last.get(y - 1);
        if (prev) years[String(y)] = Math.round((data.last.get(y)! / prev - 1) * 10000) / 100;
      }
      if (!Object.keys(years).length) return { isin, years: {}, note: `histórico demasiado corto (${ticker})` };
      return { isin, years, asOf: data.asOf };
    } catch {
      return { isin, years: {}, note: 'Yahoo no responde' };
    }
  }));

  return NextResponse.json({ results });
}
