import { Router, type IRouter } from "express";
import { GetMarketQuoteParams, GetMarketQuoteResponse, GetMarketHistoryParams, GetMarketHistoryResponse } from "@workspace/api-zod";
import { requireAuth } from "../middlewares/requireAuth";
import { createMarketDataProvider, isSupportedSymbol } from "../lib/market-data";
import { logger } from "../lib/logger";

const router: IRouter = Router();
router.use(requireAuth);

// Both local routers share only public price series and the upstream request queue.
const marketCache = globalThis as typeof globalThis & {ttDaily?:ReturnType<typeof createMarketDataProvider>};
import {dailyBudget} from "../lib/budget";
const provider = marketCache.ttDaily ??= createMarketDataProvider({
  reserve: dailyBudget(process.env.TT_USAGE_FILE),
  apiKey: () => process.env.ALPHA_VANTAGE_API_KEY,
  onFailure: (reason) => logger.warn({ provider: "Alpha Vantage", reason }, "Market history unavailable; prices withheld"),
});

router.get("/market-data/:symbol/history", async (req, res): Promise<void> => {
  const params = GetMarketHistoryParams.safeParse(req.params);
  if (!params.success || (req.query.range !== undefined && req.query.range !== "100d")) {
    res.status(400).json({ error: "Enter a symbol of one to five uppercase letters for daily history." });
    return;
  }
  res.setHeader("Cache-Control", "private, no-store");
  const history = await provider.history(params.data.symbol);
  if (history.isMock) {res.status(503).json({error:"Price history unavailable."});return;}
  GetMarketHistoryResponse.parse(history);
  // Orval coerces OpenAPI dates to Date objects; keep the documented YYYY-MM-DD wire format.
  res.json(history);
});

router.get("/market/:symbol", async (req, res): Promise<void> => {
  const params = GetMarketQuoteParams.safeParse(req.params);
  if (!params.success) {
    req.log.warn("Rejected invalid market quote symbol");
    res.status(400).json({ error: "The requested symbol is invalid." });
    return;
  }
  const symbol = params.data.symbol.toUpperCase();
  if (!isSupportedSymbol(symbol)) {
    res.status(404).json({ error: "Market quote is unavailable." });
    return;
  }
  const history = await provider.history(symbol);
  res.setHeader("Cache-Control", "private, no-store");
  if (history.isMock || history.dailyChangePercent === null) {res.status(503).json({error:"Quote unavailable."});return;}
  res.json(
    GetMarketQuoteResponse.parse({
      symbol,
      companyName: history.companyName,
      price: history.latestClose,
      changePercent: history.dailyChangePercent ?? 0,
      asOf: new Date(`${history.latestDate}T00:00:00Z`),
      source: history.provider,
    }),
  );
});

export default router;
