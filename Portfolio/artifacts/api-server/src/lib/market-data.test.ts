import test from "node:test";
import assert from "node:assert/strict";
import { createMarketDataProvider, normalizeDailyHistory, supportedCompanies, isSupportedSymbol, type SupportedSymbol } from "./market-data";

const fixedNow = () => new Date("2026-11-07T12:00:00Z");
function fixture(count = 100, symbol = "MSFT") {
  const rows: Record<string, Record<string, string>> = {};
  const end = new Date("2026-11-06T00:00:00Z");
  for (let day = 0; Object.keys(rows).length < count; day++) {
    const date = new Date(end.getTime() - day * 86_400_000);
    if ([0, 6].includes(date.getUTCDay())) continue;
    rows[date.toISOString().slice(0, 10)] = {
      "1. open": "451", "2. high": "460", "3. low": "449",
      "4. close": String(450 + day / 100), "5. volume": "12000000",
    };
  }
  return { "Meta Data": { "2. Symbol": symbol }, "Time Series (Daily)": rows };
}
const fetchJson = (body: unknown): typeof fetch => async () => new Response(JSON.stringify(body));

test("normalizes compact daily OHLCV and sorts dates chronologically", () => {
  const rows = normalizeDailyHistory(fixture());
  assert.equal(rows.length, 100);
  assert.equal(rows.at(-1)?.date, "2026-11-06");
  assert.equal(rows.at(-1)?.volume, 12000000);
  assert.ok(rows.every((row, index) => !index || row.date > rows[index - 1]!.date));
});

test("live success requests compact data, exposes normalized OHLCV and caches results", async () => {
  let calls = 0;
  const provider = createMarketDataProvider({
    apiKey: () => "unit-test-placeholder", now: fixedNow,
    fetcher: async (input) => {
      calls++;
      const url = new URL(String(input));
      assert.equal(url.searchParams.get("function"), "TIME_SERIES_DAILY");
      assert.equal(url.searchParams.get("outputsize"), "compact");
      assert.equal(url.searchParams.get("symbol"), "MSFT");
      return new Response(JSON.stringify(fixture()));
    },
  });
  const [one, two] = await Promise.all([provider.history(), provider.history()]);
  assert.equal(calls, 1);
  assert.deepEqual(one, two);
  assert.equal(one.provider, "Alpha Vantage");
  assert.equal(one.isMock, false);
  assert.equal(one.range, "100d");
  assert.equal(one.prices.length, 100);
  assert.equal(one.prices[0]?.date, "2026-06-22");
  assert.equal(one.latestDate, "2026-11-06");
  assert.equal(one.latestClose, 450);
  assert.equal(one.dailyChangePercent, Number(((450 / 450.01 - 1) * 100).toFixed(2)));
  assert.deepEqual(Object.keys(one.prices[0]!).sort(), ["close", "date", "high", "low", "open", "volume"]);
  assert.ok(!JSON.stringify(one).includes("unit-test-placeholder"));
  await provider.history();
  assert.equal(calls, 1);
});

for (const [name, apiKey, fetcher] of [
  ["missing key", undefined, fetchJson(null)],
  ["invalid key", "unit-test-placeholder", fetchJson({ "Error Message": "Invalid API key" })],
  ["rate limit", "unit-test-placeholder", fetchJson({ Note: "Rate limit" })],
  ["premium restriction", "unit-test-placeholder", fetchJson({ Information: "Premium subscription required" })],
  ["invalid data", "unit-test-placeholder", fetchJson({ "Time Series (Daily)": {} })],
  ["malformed response", "unit-test-placeholder", (async () => new Response("not JSON")) as typeof fetch],
  ["timeout", "unit-test-placeholder", (async () => { throw new DOMException("private upstream details", "TimeoutError"); }) as typeof fetch],
  ["network failure", "unit-test-placeholder", (async () => { throw new Error("private upstream details"); }) as typeof fetch],
  ["HTTP failure", "unit-test-placeholder", (async () => new Response("unavailable", { status: 503 })) as typeof fetch],
] as const) {
  test(`${name} returns clearly labeled 100-observation mock history without upstream details`, async () => {
    const reasons: string[] = [];
    const provider = createMarketDataProvider({ apiKey: () => apiKey, fetcher, now: fixedNow, onFailure: (reason) => reasons.push(reason) });
    const result = await provider.history();
    assert.equal(result.provider, "Mock Market Data Provider");
    assert.equal(result.isMock, true);
    assert.match(result.notice, /not actual market history/);
    assert.equal(result.prices.length, 100);
    assert.equal(result.range, "100d");
    assert.ok(result.prices.every((row) => row.high >= Math.max(row.open, row.close) && row.low <= Math.min(row.open, row.close) && Number.isSafeInteger(row.volume)));
    assert.equal(result.latestDate, "2026-11-06");
    assert.equal(result.latestClose, 468.35);
    assert.ok(result.prices.every((row, index) => !index || row.date > result.prices[index - 1]!.date));
    assert.ok(!JSON.stringify(result).match(/unit-test-placeholder|private upstream details|apikey/i));
    await provider.history();
    assert.equal(reasons.length, 1);
  });
}

test("rejects malformed OHLCV and impossible dates", () => {
  for (const mutate of [
    (row: Record<string, string>) => { row["4. close"] = "-1"; },
    (row: Record<string, string>) => { row["1. open"] = ""; },
    (row: Record<string, string>) => { row["5. volume"] = "NaN"; },
    (row: Record<string, string>) => { row["3. low"] = "500"; },
  ]) {
    const body = fixture();
    mutate(Object.values(body["Time Series (Daily)"])[0]!);
    assert.throws(() => normalizeDailyHistory(body));
  }
  const body = fixture();
  body["Time Series (Daily)"]["2026-02-31"] = Object.values(body["Time Series (Daily)"])[0]!;
  assert.throws(() => normalizeDailyHistory(body));
});

test("isolates cache and concurrent requests for all three allowlisted symbols", async () => {
  const calls: string[] = [];
  const provider = createMarketDataProvider({
    apiKey: () => "unit-test-placeholder", now: fixedNow,
    fetcher: async (input, options) => {
      const symbol = new URL(String(input)).searchParams.get("symbol")!;
      assert.ok(options?.signal);
      calls.push(symbol);
      return new Response(JSON.stringify(fixture(100, symbol)));
    },
  });
  for (const symbol of Object.keys(supportedCompanies) as (keyof typeof supportedCompanies)[]) {
    const results = await Promise.all([provider.history(symbol), provider.history(symbol)]);
    assert.equal(results[0].symbol, symbol);
    assert.equal(results[0].companyName, supportedCompanies[symbol]);
    assert.equal(results[0].isMock, false);
    assert.equal(results[0].prices.length, 100);
    await provider.history(symbol);
  }
  assert.deepEqual(calls, ["MSFT", "CRM", "NOW"]);
  assert.equal(isSupportedSymbol("CRM"), true);
  assert.equal(isSupportedSymbol("IBM"), true);
  assert.equal(isSupportedSymbol("constructor"), false);
  await assert.rejects(() => provider.history("BAD&X" as SupportedSymbol), /Unsupported/);
  assert.equal(calls.length, 3);
});

test("provider failure produces correctly labeled fallback for every company", async () => {
  for (const symbol of Object.keys(supportedCompanies) as (keyof typeof supportedCompanies)[]) {
    const provider = createMarketDataProvider({
      apiKey: () => "unit-test-placeholder", now: fixedNow,
      fetcher: async () => { throw new Error("private upstream details"); },
    });
    const data = await provider.history(symbol);
    assert.equal(data.symbol, symbol);
    assert.equal(data.companyName, supportedCompanies[symbol]);
    assert.equal(data.provider, "Mock Market Data Provider");
    assert.equal(data.isMock, true);
    assert.equal(data.prices.length, 100);
    assert.ok(data.latestClose > 0);
    assert.ok(!JSON.stringify(data).includes("private upstream details"));
  }
});

test("daily change uses previous trading observation, not first period close", async () => {
  const body = fixture(2, "NOW");
  const rows = Object.values(body["Time Series (Daily)"]);
  rows[0]!["4. close"] = "459";
  rows[1]!["4. close"] = "450";
  const provider = createMarketDataProvider({ apiKey: () => "unit-test-placeholder", now: fixedNow, fetcher: fetchJson(body) });
  assert.equal((await provider.history("NOW")).dailyChangePercent, 2);
  const short = createMarketDataProvider({ apiKey: () => "unit-test-placeholder", now: fixedNow, fetcher: fetchJson(fixture(1)) });
  assert.equal((await short.history()).dailyChangePercent, null);
});

test("caps observations at the latest 100 without rejecting shorter valid responses", async () => {
  for (const count of [1, 80, 160]) {
    const provider = createMarketDataProvider({ apiKey: () => "unit-test-placeholder", fetcher: fetchJson(fixture(count)), now: fixedNow });
    const result = await provider.history();
    assert.equal(result.isMock, false);
    assert.equal(result.prices.length, Math.min(count, 100));
    assert.equal(result.latestDate, "2026-11-06");
  }
});

test("rejects another company's series rather than mislabeling it as Microsoft", async () => {
  const body = fixture();
  body["Meta Data"]["2. Symbol"] = "IBM";
  const provider = createMarketDataProvider({ apiKey: () => "unit-test-placeholder", fetcher: fetchJson(body), now: fixedNow });
  assert.equal((await provider.history()).isMock, true);
});

test("cache expires and concurrent callers share the next upstream request", async () => {
  let clock = fixedNow().getTime();
  let calls = 0;
  const provider = createMarketDataProvider({
    apiKey: () => "unit-test-placeholder", now: () => new Date(clock),
    fetcher: async () => { calls++; return new Response(JSON.stringify(fixture())); },
  });
  await provider.history();
  clock += 7 * 60 * 60_000;
  await Promise.all([provider.history(), provider.history()]);
  assert.equal(calls, 2);
});
