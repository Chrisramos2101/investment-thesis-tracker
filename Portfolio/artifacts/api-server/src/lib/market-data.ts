export type HistoryPrice = { date: string; open: number; high: number; low: number; close: number; volume: number };
export const supportedCompanies = { MSFT: "Microsoft", CRM: "Salesforce", NOW: "ServiceNow" } as const;
export type SupportedSymbol = string;
const names:Record<string,string> = {...supportedCompanies,AMZN:"Amazon", AAPL:"Apple",NVDA:"NVIDIA",TSLA:"Tesla",GOOG:"Alphabet",GOOGL:"Alphabet",META:"Meta Platforms",COST:"Costco"};
export function isSupportedSymbol(symbol: string): symbol is SupportedSymbol {
  return typeof symbol === "string" && /^[A-Z]{1,5}$/.test(symbol);
}
export type MarketHistory = {
  symbol: SupportedSymbol;
  companyName: string;
  provider: "Alpha Vantage" | "Mock Market Data Provider";
  range: "100d";
  isMock: boolean;
  notice: string;
  latestDate: string;
  latestClose: number;
  changePercent: number;
  dailyChangePercent: number | null;
  prices: HistoryPrice[];
};
type FailureReason = "missing_key" | "provider_unavailable" | "provider_rejected" | "rate_limited" | "invalid_data";
class ProviderFailure extends Error {
  constructor(readonly reason: FailureReason) { super(reason); }
}

export const mockQuotes: Record<string, { companyName: string; price: number; changePercent: number }> = {
  MSFT: { companyName: "Microsoft", price: 468.35, changePercent: 0.62 },
  CRM: { companyName: "Salesforce", price: 260.50, changePercent: -0.38 },
  NOW: { companyName: "ServiceNow", price: 185.20, changePercent: 0.21 },
};

export function normalizeDailyHistory(raw: unknown): HistoryPrice[] {
  if (!raw || typeof raw !== "object") throw new ProviderFailure("invalid_data");
  const payload = raw as Record<string, unknown>;
  if (payload.Information || payload.Note || payload["Error Message"]) {
    const message = String(payload.Information ?? payload.Note ?? payload["Error Message"]);
    throw new ProviderFailure(/rate|frequency|requests per|limit/i.test(message) ? "rate_limited" : "provider_rejected");
  }
  const series = payload["Time Series (Daily)"];
  if (!series || typeof series !== "object" || Array.isArray(series)) throw new ProviderFailure("invalid_data");
  const rows = Object.entries(series).map(([date, value]): HistoryPrice => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(`${date}T00:00:00Z`)) ||
      new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date ||
      !value || typeof value !== "object") throw new ProviderFailure("invalid_data");
    const fields = value as Record<string, unknown>;
    const number = (key: string) => {
      const input = fields[key];
      if ((typeof input !== "string" && typeof input !== "number") || String(input).trim() === "") throw new ProviderFailure("invalid_data");
      const result = Number(input);
      if (!Number.isFinite(result)) throw new ProviderFailure("invalid_data");
      return result;
    };
    const row = { date, open: number("1. open"), high: number("2. high"), low: number("3. low"), close: number("4. close"), volume: number("5. volume") };
    if (Math.min(row.open, row.high, row.low, row.close) <= 0 ||
      row.high < Math.max(row.open, row.close, row.low) ||
      row.low > Math.min(row.open, row.close, row.high) ||
      !Number.isSafeInteger(row.volume) || row.volume < 0) throw new ProviderFailure("invalid_data");
    return row;
  }).sort((a, b) => a.date.localeCompare(b.date));
  if (!rows.length) throw new ProviderFailure("invalid_data");
  return rows;
}

function toHistory(prices: HistoryPrice[], isMock: boolean, symbol: SupportedSymbol): MarketHistory {
  const first = prices[0]!;
  const last = prices[prices.length - 1]!;
  return {
    symbol, companyName: names[symbol] ?? symbol, range: "100d",
    provider: isMock ? "Mock Market Data Provider" : "Alpha Vantage",
    isMock,
    notice: isMock
      ? "Live history is unavailable. Illustrative mock prices are shown, not actual market history."
      : "Daily closing prices, not adjusted for splits or dividends. Historical market data for research context only.",
    latestDate: last.date, latestClose: last.close,
    changePercent: Number(((last.close / first.close - 1) * 100).toFixed(2)),
    dailyChangePercent: prices.length > 1 ? Number(((last.close / prices[prices.length - 2]!.close - 1) * 100).toFixed(2)) : null,
    prices,
  };
}

export function mockHistory(now: Date, symbol: SupportedSymbol = "MSFT"): MarketHistory {
  const latest = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  // A daily close is only complete after the trading day; the mock uses prior weekdays.
  latest.setUTCDate(latest.getUTCDate() - 1);
  while (latest.getUTCDay() === 0 || latest.getUTCDay() === 6) latest.setUTCDate(latest.getUTCDate() - 1);
  const dates: string[] = [];
  for (const cursor = new Date(latest); dates.length < 100; cursor.setUTCDate(cursor.getUTCDate() - 1)) {
    if (cursor.getUTCDay() !== 0 && cursor.getUTCDay() !== 6) dates.push(cursor.toISOString().slice(0, 10));
  }
  dates.reverse();
  const raw = dates.map((date, index) => ({
    date, close: 405 + index * 0.45 + Math.sin(index / 7) * 8 + Math.cos(index / 3) * 2,
  }));
  const offset = (mockQuotes[symbol]?.price ?? 100) - raw[raw.length - 1]!.close;
  return toHistory(raw.map(({ date, close }, index) => {
    const price = Number((close + offset).toFixed(2));
    const open = Number((price + Math.sin(index) * 1.5).toFixed(2));
    return {
      date, open, close: price,
      high: Number((Math.max(open, price) + 2).toFixed(2)),
      low: Number((Math.min(open, price) - 2).toFixed(2)),
      volume: 12_000_000 + index * 31_000,
    };
  }), true, symbol);
}

export function createMarketDataProvider(options: {
  reserve?: () => boolean;
  apiKey: () => string | undefined;
  fetcher?: typeof fetch;
  now?: () => Date;
  onFailure?: (reason: FailureReason, symbol: SupportedSymbol) => void;
}) {
  const fetcher = options.fetcher ?? fetch;
  const now = options.now ?? (() => new Date());
  const cache = new Map<SupportedSymbol, { value: MarketHistory; expiresAt: number }>();
  const pending = new Map<SupportedSymbol, Promise<MarketHistory>>();
  let nextRequestAt = 0;
  async function load(symbol: SupportedSymbol): Promise<MarketHistory> {
    let value: MarketHistory;
    try {
      const key = options.apiKey();
      if (!key) throw new ProviderFailure("missing_key");
      // One shared queue across companies avoids a burst when the dashboard loads.
      // Reserve the slot synchronously so concurrent symbols cannot share a slot.
      const startAt = Math.max(Date.now(), nextRequestAt);
      nextRequestAt = startAt + 1_200;
      const wait = startAt - Date.now();
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      if(options.reserve && !options.reserve()) throw new ProviderFailure("rate_limited");
      const url = new URL("https://www.alphavantage.co/query");
      url.searchParams.set("function", "TIME_SERIES_DAILY");
      url.searchParams.set("symbol", symbol);
      url.searchParams.set("outputsize", "compact");
      url.searchParams.set("apikey", key);
      const response = await fetcher(url, { redirect:"error", signal: AbortSignal.timeout(10_000), headers: { Accept: "application/json" } });
      if (!response.ok) throw new ProviderFailure("provider_unavailable");
      const payload = await response.json();
      const rows = normalizeDailyHistory(payload);
      const metadata = (payload as Record<string, unknown>)["Meta Data"];
      if (!metadata || typeof metadata !== "object" ||
        (metadata as Record<string, unknown>)["2. Symbol"] !== symbol) throw new ProviderFailure("invalid_data");
      const last = rows[rows.length - 1]!;
      if (last.date > now().toISOString().slice(0, 10)) throw new ProviderFailure("invalid_data");
      value = toHistory(rows.slice(-100), false, symbol);
    } catch (error) {
      const reason = error instanceof ProviderFailure ? error.reason : "provider_unavailable";
      // Never log the URL, upstream body, API key, or thrown network error.
      options.onFailure?.(reason, symbol);
      value = mockHistory(now(), symbol);
    }
    if(cache.size>=128) cache.delete(cache.keys().next().value!);
    cache.set(symbol, { value, expiresAt: now().getTime() + (value.isMock ? 5 * 60_000 : 6 * 60 * 60_000) });
    return value;
  }
  return {
    async history(symbol: SupportedSymbol = "MSFT"): Promise<MarketHistory> {
      // Defense in depth for untyped callers: never send arbitrary symbols upstream.
      if (!isSupportedSymbol(symbol)) throw new Error("Unsupported market symbol.");
      const cached = cache.get(symbol);
      if (cached && cached.expiresAt > now().getTime()) return cached.value;
      let request = pending.get(symbol);
      if (!request) {
        if(pending.size>=6) return mockHistory(now(),symbol);
        request = load(symbol).finally(() => { pending.delete(symbol); });
        pending.set(symbol, request);
      }
      return request;
    },
  };
}
