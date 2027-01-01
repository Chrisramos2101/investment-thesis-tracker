import { BarChart3 } from 'lucide-react';
import { getGetMarketHistoryQueryKey, useGetMarketHistory } from '@workspace/api-client-react';
import type { MarketSymbol } from './market-history-chart';

function MarketPulseQuote({ symbol, label }: { symbol: MarketSymbol; label:string }) {
  const query = useGetMarketHistory(symbol, {
    query: { queryKey: getGetMarketHistoryQueryKey(symbol), staleTime: 15 * 60_000, retry: false },
  });
  const data = query.data;
  if (query.isLoading) return <div className="market-loading" aria-label={`Loading ${symbol}`} />;
  if (!data || data.isMock || data.symbol!==symbol || query.isError) return <div><div className="market-symbol">{symbol}<span>{label}</span></div><div className="market-unavailable">Price unavailable</div></div>;
  const day = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${data.latestDate.slice(0, 10)}T00:00:00Z`));
  return <div data-testid={`market-pulse-${symbol}`}>
    <div className="market-symbol">{symbol}<span>{data.companyName===symbol ? label : data.companyName}</span></div>
    <div className="market-price">${data.latestClose.toFixed(2)} <small className={(data.dailyChangePercent ?? 0) >= 0 ? 'positive' : 'negative'}>{data.dailyChangePercent === null ? '—' : `${data.dailyChangePercent >= 0 ? '+' : ''}${data.dailyChangePercent.toFixed(2)}% daily`}</small></div>
    <div className="market-foot"><span>Close {day}</span><span>{data.provider}{data.isMock ? ' · Simulated' : ''}</span></div>
  </div>;
}

export function MarketPulse({entries}: {entries:{symbol:string;label:string}[]}) {
  return <div className="market-card">
    <div className="market-heading"><div><span>MARKET PULSE</span><b>Reference only · Daily closes · USD</b></div><BarChart3 size={17} /></div>
    {entries.map(({symbol,label}) => <MarketPulseQuote key={symbol} symbol={symbol} label={label} />)}
    {!entries.length && <p className="quiet-copy">Add a ticker to a thesis to see daily closes here.</p>}
  </div>;
}
