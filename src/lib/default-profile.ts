import { config } from "./config";
import type { SearchProfileInput } from "./types";

export function defaultProfileInput(): SearchProfileInput {
  return {
    name: "BLR Europe November 2026",
    origin: "BLR",
    month: "2026-11",
    scope: "western-central-europe",
    minStayDays: 10,
    maxStayDays: 15,
    currency: config.defaultCurrency,
    adults: 1,
    cabins: ["economy", "business"],
    allowOpenJaw: true,
    maxStops: 2,
    maxDurationMinutes: 1_800,
    budget: "balanced",
    enabled: true,
  };
}
