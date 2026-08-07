import path from "node:path";

try {
  process.loadEnvFile?.(".env");
} catch {
  // Next.js may already have loaded the environment; a missing local .env is valid.
}

function integerEnv(name: string, fallback: number): number {
  const value = process.env[name];
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const config = {
  serpApiKey: process.env.SERPAPI_API_KEY ?? "",
  databasePath: path.resolve(
    process.cwd(),
    process.env.DATABASE_PATH ?? "./data/flight-matrix.db",
  ),
  serpApiGl: process.env.SERPAPI_GL ?? "in",
  serpApiHl: process.env.SERPAPI_HL ?? "en",
  defaultCurrency: process.env.DEFAULT_CURRENCY ?? "INR",
  providerCacheTtlMinutes: integerEnv("PROVIDER_CACHE_TTL_MINUTES", 55),
  notifyWebhookUrl: process.env.NOTIFY_WEBHOOK_URL ?? "",
  priceDropNotifyPercent: integerEnv("PRICE_DROP_NOTIFY_PERCENT", 7),
  searchConcurrency: Math.max(1, integerEnv("SEARCH_CONCURRENCY", 4)),
};

export function requireSerpApiKey(): string {
  if (!config.serpApiKey) {
    throw new Error(
      "SERPAPI_API_KEY is missing. Copy .env.example to .env and add your SerpApi key.",
    );
  }
  return config.serpApiKey;
}
