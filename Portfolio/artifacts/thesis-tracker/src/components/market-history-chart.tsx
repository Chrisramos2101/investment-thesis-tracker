import { useMemo } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getGetMarketHistoryQueryKey, useGetMarketHistory } from '@workspace/api-client-react';

export type MarketSymbol = string;
const parseDay = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00Z`).getTime();
const dayFmt = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const monthFmt = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' });
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });

function ChartTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: { t: number; close: number } }> }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return <div className="mh-tooltip"><span>{dayFmt.format(p.t)}</span>{usd.format(p.close)} close</div>;
}

export function MarketHistoryChart({ symbol }: { symbol: MarketSymbol }) {
  const q = useGetMarketHistory(symbol, {
    query: { queryKey: getGetMarketHistoryQueryKey(symbol), retry: false, staleTime: 15 * 60_000 },
  });
  const data = q.isError || q.data?.isMock || q.data?.symbol!==symbol ? undefined : q.data;
  const points = useMemo(() => (data?.prices ?? []).map((p) => ({ t: parseDay(p.date), close: p.close })).sort((a, b) => a.t - b.t), [data]);
  const ticks = useMemo(() => {
    const out: number[] = [];
    const seen = new Set<string>();
    for (const p of points) {
      const d = new Date(p.t);
      const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
      if (!seen.has(key)) { seen.add(key); out.push(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); }
    }
    return out.filter((t) => points.length && t >= points[0].t);
  }, [points]);

  const summary = data && points.length
    ? `${data.isMock ? 'Simulated mock data, not actual market prices. ' : ''}${data.companyName} (${data.symbol}) daily closing prices from ${dayFmt.format(points[0].t)} to ${dayFmt.format(points[points.length - 1].t)}, ranging from ${usd.format(Math.min(...points.map((p) => p.close)))} to ${usd.format(Math.max(...points.map((p) => p.close)))}. Latest close ${usd.format(data.latestClose)} on ${dayFmt.format(parseDay(data.latestDate))}; change over ${points.length} observations ${data.changePercent >= 0 ? '+' : ''}${data.changePercent.toFixed(2)}%. Source: ${data.provider}.`
    : '';

  return <section className="mh-section" aria-labelledby="mh-title" data-testid="section-market-history">
    <div className="mh-card">
      <div className="mh-head">
        <div>
          <div className="eyebrow">MARKET CONTEXT</div>
          <h2 id="mh-title">{symbol} Price History</h2>
          <p>{data ? points.length+" trading days" : "Daily closes · USD"}</p>
        </div>
        {data && <div className="mh-latest">
          <small>{data.isMock ? 'LATEST MOCK CLOSE' : 'LATEST CLOSE'}</small>
          <b data-testid="text-market-latest-close">{usd.format(data.latestClose)}</b>
          <small data-testid="text-market-latest-date">{dayFmt.format(parseDay(data.latestDate))} · <span className={(data.dailyChangePercent ?? 0) >= 0 ? 'positive' : 'negative'} data-testid="text-market-change">{data.dailyChangePercent === null ? 'Daily change unavailable' : `${data.dailyChangePercent >= 0 ? '+' : ''}${data.dailyChangePercent.toFixed(2)}% vs prior close`}</span></small>
        </div>}
      </div>

      {q.isLoading ? <div className="mh-skeleton" aria-label="Loading price history" data-testid="status-market-history-loading" />
        : q.isError || !data ? <div className="mh-error" role="alert" data-testid="status-market-history-error">
          <span>No daily closes available for {symbol}. Check the ticker or try again later.</span>
          <button className="btn btn-outline" onClick={() => q.refetch()} disabled={q.isFetching} data-testid="button-retry-market-history"><RotateCcw size={14} /> Try again</button>
        </div>
        : <>
          {data.isMock && <div className="mh-warning" role="note" data-testid="status-market-history-mock">
            <AlertTriangle size={15} aria-hidden="true" />
            <span><b>Simulated prices.</b> This chart uses sample data for demonstration and does not reflect actual trading history.</span>
          </div>}
          {!data.isMock && data.notice && <div className="mh-foot" style={{ borderTop: 0, marginTop: 10 }}><span>{data.notice}</span></div>}
          <p className="sr-only" data-testid="text-market-history-summary">{summary}</p>
          <div className="mh-chart" aria-hidden="true" data-testid="chart-market-history">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={points} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#e2dfd2" vertical={false} />
                <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} ticks={ticks} tickFormatter={(t: number) => monthFmt.format(t)} tick={{ fill: '#8d958b', fontSize: 10, fontFamily: 'DM Mono' }} axisLine={{ stroke: '#d6d2c4' }} tickLine={false} />
                <YAxis domain={['auto', 'auto']} width={58} tickFormatter={(v: number) => `$${v.toFixed(0)}`} tick={{ fill: '#8d958b', fontSize: 10, fontFamily: 'DM Mono' }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip />} cursor={{ stroke: '#b9b39f', strokeDasharray: '3 3' }} />
                <Line type="monotone" dataKey="close" stroke="#3f6a52" strokeWidth={1.6} dot={false} activeDot={{ r: 3.5, fill: '#294b3f', stroke: '#f3f1e7' }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mh-foot">
            <span data-testid="text-market-provider">Provider: {data.provider}{data.isMock ? ' (simulated)' : ''}</span>
            <span>{points.length} observations · {points.length ? `${dayFmt.format(points[0].t)} – ${dayFmt.format(points[points.length - 1].t)}` : ''}</span>
            <span>Daily close · USD · Reference only, not investment advice</span>
          </div>
        </>}
    </div>
  </section>;
}
