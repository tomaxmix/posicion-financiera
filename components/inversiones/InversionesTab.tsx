'use client';

import { useState } from 'react';
import { Fund } from '@/lib/types';
import FundChart from './FundChart';
import { fmt2, fmtPct, fmtPeso, COLORS_INV, sourceLabel, BROKER_LABELS } from '@/lib/utils';
import { InvDonut, BarChart, PctBars } from '@/components/shared/Charts';
import AllocBars from './AllocBars';
import Tag from '@/components/shared/Tag';
import { thisYear, portfolioYear, ytdEuros, yearsWithData } from '@/lib/returns';

/* Un % con su color, o una raya si no hay dato */
function Pct({ v, bold = true }: { v: number | null | undefined; bold?: boolean }) {
  if (v == null) return <span style={{ color: '#334155' }}>—</span>;
  return <span style={{ fontWeight: bold ? 700 : 500, color: v >= 0 ? '#10b981' : '#ef4444' }}>{fmtPct(v)}</span>;
}

const YEARS_SHOWN = 6;   // años en la tabla y el gráfico de "Por año" (el actual incluido)

/* Fecha y fuente del último precio/valor; ámbar si tiene más de 10 días */
const STALE_MS = 10 * 86_400_000;
function priceStamp(f: Fund) {
  if (!f.lastPriceDate) return { text: '—', stale: false };
  const src = sourceLabel(f.priceSource);
  return {
    text:  src ? `${f.lastPriceDate} · ${src}` : f.lastPriceDate,
    stale: Date.now() - Date.parse(f.lastPriceDate) > STALE_MS,
  };
}

interface Props {
  funds: Fund[];
  onDeleteFund?: (id: string) => void;
  onSaveFunds?: (funds: Fund[]) => void;
}

export default function InversionesTab({ funds, onDeleteFund, onSaveFunds }: Props) {
  const [invTab,      setInvTab]      = useState('overview');
  const [expandedId,  setExpandedId]  = useState<string | null>(null);

  const invTotal = funds.reduce((s, f) => s + (f.m || 0), 0);
  const ti       = funds.reduce((s, f) => s + (f.inv || 0), 0);
  const pl       = invTotal - ti;
  const plp      = ti ? pl / ti * 100 : 0;
  const neg      = funds.filter(f => f.r < 0).length;
  const best     = [...funds].sort((a, b) => ((b.m||0)-(b.inv||0)) - ((a.m||0)-(a.inv||0)))[0];

  // Rentabilidad del año (ver lib/returns.ts)
  const year     = thisYear();
  const ytd      = portfolioYear(funds, year);
  const ytdEur   = ytdEuros(funds, year);
  const years    = yearsWithData(funds).slice(-YEARS_SHOWN);
  const asOf     = funds.map(f => f.annualAsOf).filter(Boolean).sort().pop();

  /* % escrito a mano, para fondos sin histórico público (planes de pensiones…) */
  const editManual = (f: Fund, y: string) => {
    if (!onSaveFunds || f.annualSource === 'yahoo') return;
    const cur = f.annual?.[y];
    const txt = prompt(`Rentabilidad de ${f.short} en ${y} (%).\nEjemplo: 4,5 o -2,1. Déjalo vacío para borrarlo.`, cur == null ? '' : String(cur).replace('.', ','));
    if (txt === null) return;
    const annual = { ...(f.annual ?? {}) };
    const n = parseFloat(txt.replace(',', '.'));
    if (txt.trim() === '') delete annual[y];
    else if (Number.isFinite(n)) annual[y] = n;
    else return alert('No es un número válido.');
    onSaveFunds(funds.map(x => x.id === f.id ? { ...x, annual, annualSource: 'manual' } : x));
  };

  const card   = { background: '#111827', border: '1px solid #1f2937', borderRadius: 14, padding: '1.25rem 1.5rem' } as React.CSSProperties;
  const cardSm = { background: '#111827', border: '1px solid #1f2937', borderRadius: 12, padding: '1rem 1.1rem' } as React.CSSProperties;
  const sec    = { fontSize: 10, fontWeight: 700, color: '#3b82f6', textTransform: 'uppercase' as const, letterSpacing: '0.12em', marginBottom: '0.75rem' };

  return (
    <div>
      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 8, marginBottom: '1rem' }}>
        {[
          { lbl: 'Valor total',     val: fmt2(invTotal) + ' €', sub: funds.length + ' posiciones',           c: '' },
          { lbl: 'Capital inv.',    val: fmt2(ti) + ' €',       sub: 'Coste histórico',                      c: '' },
          { lbl: 'Desde inicio',    val: fmtPct(plp),           sub: (pl >= 0 ? '+' : '') + fmt2(pl) + ' €', c: pl >= 0 ? '#10b981' : '#ef4444' },
          ytd
            ? { lbl: `En ${year}`, val: fmtPct(ytd.pct), sub: (ytdEur >= 0 ? '+' : '') + fmt2(ytdEur) + ' € · aprox.', c: ytd.pct >= 0 ? '#10b981' : '#ef4444' }
            : { lbl: `En ${year}`, val: '—', sub: 'pulsa ⟳ Precios', c: '' },
          { lbl: 'En negativo',     val: String(neg),            sub: 'posiciones',                           c: neg > 0 ? '#ef4444' : '#10b981' },
          { lbl: 'Mayor plusvalía', val: fmt2((best?.m||0)-(best?.inv||0)) + ' €', sub: best?.short || '',  c: '#10b981' },
        ].map(m => (
          <div key={m.lbl} style={cardSm}>
            <div style={{ fontSize: 10, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>{m.lbl}</div>
            <div style={{ fontSize: 17, fontWeight: 700, color: m.c || '#f1f5f9' }}>{m.val}</div>
            <div style={{ fontSize: 11, color: m.c || '#475569', marginTop: 2 }}>{m.sub}</div>
          </div>
        ))}
      </div>

      {/* Sub-tabs */}
      <div style={{ display: 'flex', gap: 2, marginBottom: '1rem', background: '#111827', borderRadius: 10, padding: 4, width: 'fit-content', border: '1px solid #1f2937', flexWrap: 'wrap' as const }}>
        {[['overview','Visión general'],['fondos','Fondos'],['anual','Por año'],['plusvalias','Plusvalías'],['alloc','Distribución']].map(([k,v]) => (
          <button key={k} onClick={() => setInvTab(k)} style={{
            background: invTab === k ? '#0a0f1e' : 'transparent',
            color: invTab === k ? '#f1f5f9' : '#64748b',
            border: 'none', borderRadius: 7, padding: '6px 12px',
            boxShadow: invTab === k ? '0 1px 4px rgba(0,0,0,0.5)' : 'none',
            fontSize: 12, cursor: 'pointer', fontWeight: 500,
          }}>{v}</button>
        ))}
      </div>

      {/* Overview */}
      {invTab === 'overview' && (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
            <div style={card}>
              <div style={sec}>Distribución por valor</div>
              <div style={{ position: 'relative', height: 200 }}><InvDonut funds={funds} /></div>
            </div>
            <div style={card}>
              <div style={sec}>Leyenda</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, overflowY: 'auto', maxHeight: 210 }}>
                {funds.map((f, i) => (
                  <div key={f.id} style={{ display: 'flex', alignItems: 'center', fontSize: 12 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: COLORS_INV[i % COLORS_INV.length], flexShrink: 0, marginRight: 8 }} />
                    <span style={{ flex: 1, color: '#64748b', fontSize: 11 }}>{f.short}</span>
                    <span style={{ fontWeight: 600, color: '#e2e8f0', fontSize: 11 }}>{fmt2(f.m)} €</span>
                    <span style={{ color: '#64748b', fontSize: 11, width: 52, textAlign: 'right', flexShrink: 0 }}>{fmtPeso(invTotal ? (f.m || 0) / invTotal * 100 : 0)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Tabla plusvalías */}
          <div style={{ ...card, marginBottom: '1rem', padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '1rem 1.25rem 0.5rem' }}><div style={sec}>Plusvalía por fondo</div></div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr>{['Fondo','Capital inv.','Valor actual','Plusvalía','Desde inicio',`En ${year}`,'Precio publicado'].map(h => (
                    <th key={h} style={{ fontSize: 10, color: '#475569', fontWeight: 600, textAlign: h === 'Fondo' ? 'left' : 'right', padding: '8px 12px', borderBottom: '1px solid #1f2937', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>{h}</th>
                  ))}</tr>
                </thead>
                <tbody>
                  {[...funds].sort((a,b) => ((b.m||0)-(b.inv||0))-((a.m||0)-(a.inv||0))).map(f => {
                    const p = (f.m||0) - (f.inv||0);
                    const stamp = priceStamp(f);
                    return (
                      <tr key={f.id} style={{ borderBottom: '1px solid #0f172a' }}>
                        <td style={{ padding: '8px 12px', fontWeight: 600, color: '#e2e8f0' }}>{f.short}</td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', color: '#64748b' }}>{fmt2(f.inv)} €</td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', color: '#e2e8f0' }}>{fmt2(f.m)} €</td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 700, color: p >= 0 ? '#10b981' : '#ef4444' }}>{p >= 0 ? '+' : ''}{fmt2(p)} €</td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 700, color: f.r >= 0 ? '#10b981' : '#ef4444' }}>{fmtPct(f.r)}</td>
                        <td style={{ padding: '8px 12px', textAlign: 'right' }}><Pct v={f.annual?.[year]} /></td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', color: stamp.stale ? '#f59e0b' : '#334155', fontSize: 10, whiteSpace: 'nowrap' }}>
                          {stamp.text}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr style={{ borderTop: '2px solid #1f2937' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 700, color: '#f1f5f9' }}>Total</td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#e2e8f0' }}>{fmt2(ti)} €</td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#e2e8f0' }}>{fmt2(invTotal)} €</td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: pl >= 0 ? '#10b981' : '#ef4444' }}>{pl >= 0 ? '+' : ''}{fmt2(pl)} €</td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: plp >= 0 ? '#10b981' : '#ef4444' }}>{fmtPct(plp)}</td>
                    <td style={{ padding: '10px 12px', textAlign: 'right' }}><Pct v={ytd?.pct} /></td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div style={card}><div style={sec}>Peso por tipo de activo</div><AllocBars funds={funds} /></div>
        </div>
      )}

      {/* Fondos — con desplegable de gráfico y botón eliminar */}
      {invTab === 'fondos' && (
        <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
          {/* Cabecera tabla */}
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 90px 110px 110px 80px 80px 36px 36px', gap: 0, padding: '8px 12px 6px', borderBottom: '1px solid #1f2937' }}>
            {['Fondo','Tipo','Valor actual','Capital inv.','Desde inicio',`En ${year}`,'',''].map((h, i) => (
              <div key={i} style={{ fontSize: 10, color: '#475569', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: i >= 2 ? 'right' : 'left' }}>{h}</div>
            ))}
          </div>

          {funds.map(f => {
            const isOpen = expandedId === f.id;
            return (
              <div key={f.id} style={{ borderBottom: '1px solid #0f172a' }}>
                {/* Fila principal */}
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 90px 110px 110px 80px 80px 36px 36px', gap: 0, padding: '10px 12px', alignItems: 'center', cursor: 'pointer' }}
                  onClick={() => setExpandedId(isOpen ? null : f.id)}>
                  <div>
                    <div style={{ fontWeight: 600, color: '#e2e8f0', fontSize: 12 }}>{f.short}</div>
                    <div style={{ fontSize: 10, color: '#334155', marginTop: 1 }}>
                      {f.isin}{f.broker ? ` · ${BROKER_LABELS[f.broker]}` : ''}
                    </div>
                    {f.lastPriceDate && (
                      <div style={{ fontSize: 9, color: priceStamp(f).stale ? '#f59e0b' : '#1e3a5f', marginTop: 1 }}>
                        precio: {priceStamp(f).text}
                      </div>
                    )}
                  </div>
                  <div><Tag type={f.type} /></div>
                  <div style={{ textAlign: 'right', fontWeight: 600, color: '#e2e8f0', fontSize: 12 }}>{fmt2(f.m)} €</div>
                  <div style={{ textAlign: 'right', color: '#64748b', fontSize: 12 }}>{fmt2(f.inv)} €</div>
                  <div style={{ textAlign: 'right', fontWeight: 700, fontSize: 12, color: f.r >= 0 ? '#10b981' : '#ef4444' }}>{fmtPct(f.r)}</div>
                  <div style={{ textAlign: 'right', fontSize: 12 }}><Pct v={f.annual?.[year]} /></div>
                  {/* Botón expandir */}
                  <div style={{ textAlign: 'center' }}>
                    <span style={{ fontSize: 12, color: '#475569', transition: 'transform 0.2s', display: 'inline-block', transform: isOpen ? 'rotate(90deg)' : 'rotate(0deg)' }}>▶</span>
                  </div>
                  {/* Botón eliminar */}
                  <div style={{ textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                    {onDeleteFund && (
                      <button
                        onClick={() => {
                          if (confirm(`¿Eliminar "${f.short}" de tu cartera?`)) onDeleteFund(f.id);
                        }}
                        title="Eliminar fondo"
                        style={{ background: 'none', border: '1px solid #ef444433', borderRadius: 5, color: '#ef4444', cursor: 'pointer', fontSize: 11, padding: '2px 6px', lineHeight: 1.4 }}
                      >✕</button>
                    )}
                  </div>
                </div>

                {/* Gráfico expandible */}
                {isOpen && <FundChart fund={f} />}
              </div>
            );
          })}
        </div>
      )}

      {/* Por año: la cartera año a año, el año en curso por fondo y la tabla completa */}
      {invTab === 'anual' && (() => {
        if (!years.length) return (
          <div style={{ ...card, color: '#64748b', fontSize: 13 }}>
            Todavía no hay rentabilidades por año. Pulsa <b style={{ color: '#e2e8f0' }}>⟳ Precios</b> arriba para traerlas de Yahoo.
          </div>
        );
        const perYear   = years.map(y => ({ y, p: portfolioYear(funds, y) }));
        const ytdFunds  = funds.filter(f => f.annual?.[year] != null).sort((a, b) => b.annual![year] - a.annual![year]);
        const noData    = funds.filter(f => f.annual?.[year] == null);
        const th = { fontSize: 10, color: '#475569', fontWeight: 600, padding: '8px 12px', borderBottom: '1px solid #1f2937', textTransform: 'uppercase' as const, letterSpacing: '0.05em', whiteSpace: 'nowrap' as const };
        const lowCoverage = perYear.filter(({ p }) => p && p.coverage < 0.95);
        return (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(340px,1fr))', gap: '1rem', marginBottom: '1rem' }}>
              <div style={card}>
                <div style={sec}>La cartera, año a año</div>
                <div style={{ position: 'relative', height: 260 }}>
                  <PctBars items={perYear.map(({ y, p }) => ({ label: y === year ? `${y} (en curso)` : y, value: p?.pct ?? null }))} />
                </div>
                <div style={{ fontSize: 10, color: '#475569', marginTop: 8, lineHeight: 1.5 }}>
                  Cómo le fue cada año a la cartera que tienes hoy: media de los fondos ponderada por su valor actual.
                  Es aproximada, no tiene en cuenta compras ni ventas de mitad de año.
                  {lowCoverage.length > 0 && <> Años con fondos sin dato: {lowCoverage.map(({ y, p }) => `${y} (cubre el ${Math.round(p!.coverage * 100)} %)`).join(', ')}.</>}
                </div>
              </div>
              <div style={card}>
                <div style={sec}>{year} por fondo</div>
                <div style={{ position: 'relative', height: Math.max(ytdFunds.length * 30 + 50, 260) }}>
                  <PctBars horizontal items={ytdFunds.map(f => ({ label: f.short, value: f.annual![year] }))} />
                </div>
                {noData.length > 0 && (
                  <div style={{ fontSize: 10, color: '#475569', marginTop: 8 }}>
                    Sin dato de {year}: {noData.map(f => f.short).join(', ')}. Escríbelo a mano en la tabla de abajo.
                  </div>
                )}
              </div>
            </div>

            <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '1rem 1.25rem 0.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
                <div style={sec}>Rentabilidad por año natural</div>
                <div style={{ fontSize: 10, color: '#334155' }}>{asOf ? `${year}: hasta el ${asOf}` : ''} · ✎ = escrito a mano, pulsa para cambiarlo</div>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr>
                      <th style={{ ...th, textAlign: 'left' }}>Fondo</th>
                      {years.map(y => <th key={y} style={{ ...th, textAlign: 'right' }}>{y === year ? `${y} *` : y}</th>)}
                      <th style={{ ...th, textAlign: 'right' }}>Desde inicio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...funds].sort((a, b) => (b.m || 0) - (a.m || 0)).map(f => {
                      const manual = f.annualSource !== 'yahoo' && !!onSaveFunds;
                      return (
                        <tr key={f.id} style={{ borderBottom: '1px solid #0f172a' }}>
                          <td style={{ padding: '8px 12px', fontWeight: 600, color: '#e2e8f0', whiteSpace: 'nowrap' }}>
                            {f.short}{manual && <span style={{ color: '#475569', fontWeight: 400 }}> ✎</span>}
                          </td>
                          {years.map(y => (
                            <td key={y}
                              onClick={manual ? () => editManual(f, y) : undefined}
                              title={manual ? 'Pulsa para escribir el % de este año' : undefined}
                              style={{ padding: '8px 12px', textAlign: 'right', cursor: manual ? 'pointer' : 'default', background: manual ? '#0f172a' : undefined }}>
                              <Pct v={f.annual?.[y]} bold={false} />
                            </td>
                          ))}
                          <td style={{ padding: '8px 12px', textAlign: 'right' }}><Pct v={f.r} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr style={{ borderTop: '2px solid #1f2937' }}>
                      <td style={{ padding: '10px 12px', fontWeight: 700, color: '#f1f5f9' }}>Cartera</td>
                      {perYear.map(({ y, p }) => <td key={y} style={{ padding: '10px 12px', textAlign: 'right' }}><Pct v={p?.pct} /></td>)}
                      <td style={{ padding: '10px 12px', textAlign: 'right' }}><Pct v={plp} /></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div style={{ fontSize: 10, color: '#334155', padding: '8px 12px 12px' }}>
                * {year} en curso: desde el 31/12 pasado hasta el último precio. Los años se calculan con los precios de cierre del 31/12 de Yahoo Finance.
              </div>
            </div>
          </div>
        );
      })()}

      {/* Plusvalías */}
      {invTab === 'plusvalias' && (
        <div style={card}>
          <div style={sec}>Rentabilidad acumulada por posición</div>
          <div style={{ position: 'relative', height: Math.max(funds.length * 38 + 80, 300) }}>
            <BarChart funds={funds} />
          </div>
        </div>
      )}

      {/* Distribución */}
      {invTab === 'alloc' && (
        <div style={card}><div style={sec}>Distribución por tipo de activo</div><AllocBars funds={funds} /></div>
      )}
    </div>
  );
}
