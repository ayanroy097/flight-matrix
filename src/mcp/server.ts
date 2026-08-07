import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import * as z from "zod/v4";
import { config } from "../lib/config";
import {
  getProfile,
  listHistoricalOffers,
  listOffers,
  listProfiles,
  upsertProfile,
} from "../lib/repository";
import { runSearch } from "../lib/search-engine";
import { CABINS, SCOPES, SEARCH_BUDGETS } from "../lib/types";

function jsonResult(value: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
  };
}

function createServer(): McpServer {
  const server = new McpServer(
    { name: "flight-matrix", version: "0.1.0" },
    {
      instructions:
        "Use list_profiles first. search_flexible_flights performs a live fare scan and can consume provider quota; use get_best_itineraries for already-cached/latest results when a fresh scan is not required. Verified fares are preferable to separate-ticket theoretical combinations.",
    },
  );

  server.registerTool(
    "list_profiles",
    {
      description: "List configured flexible flight-search profiles.",
      inputSchema: z.object({}),
    },
    async () => jsonResult(listProfiles()),
  );

  server.registerTool(
    "upsert_profile",
    {
      description: "Create or update a tracked flexible flight-search profile.",
      inputSchema: z.object({
        name: z.string().min(1),
        origin: z.string().length(3),
        month: z.string().regex(/^\d{4}-\d{2}$/),
        scope: z.enum(SCOPES),
        minStayDays: z.number().int().min(1).max(90),
        maxStayDays: z.number().int().min(1).max(120),
        currency: z.string().length(3).default(config.defaultCurrency),
        adults: z.number().int().min(1).max(9).default(1),
        cabins: z.array(z.enum(CABINS)).min(1).default(["economy", "business"]),
        allowOpenJaw: z.boolean().default(true),
        maxStops: z.number().int().min(0).max(4).nullable().default(2),
        maxDurationMinutes: z.number().int().min(60).max(4_000).nullable().default(1_800),
        budget: z.enum(SEARCH_BUDGETS).default("balanced"),
        enabled: z.boolean().default(true),
      }),
    },
    async (input) => {
      if (input.maxStayDays < input.minStayDays) {
        throw new Error("maxStayDays must be >= minStayDays");
      }
      return jsonResult(
        upsertProfile({
          ...input,
          origin: input.origin.toUpperCase(),
          currency: input.currency.toUpperCase(),
        }),
      );
    },
  );

  server.registerTool(
    "search_flexible_flights",
    {
      description:
        "Run the live optimizer for a profile: deal discovery, batched exact one-way scans, all valid local date/open-jaw combinations, and top multi-city verification.",
      inputSchema: z.object({ profileId: z.number().int().positive() }),
    },
    async ({ profileId }) => {
      const profile = getProfile(profileId);
      if (!profile) throw new Error(`Profile ${profileId} not found`);
      return jsonResult(await runSearch(profile));
    },
  );

  server.registerTool(
    "get_best_itineraries",
    {
      description: "Read the best offers from the latest successful search without consuming fare API quota.",
      inputSchema: z.object({
        profileId: z.number().int().positive(),
        cabin: z.enum(CABINS).optional(),
        verifiedOnly: z.boolean().default(false),
        limit: z.number().int().min(1).max(100).default(20),
      }),
    },
    async ({ profileId, cabin, verifiedOnly, limit }) => {
      const offers = listOffers(profileId, 250)
        .filter((offer) => !cabin || offer.cabin === cabin)
        .filter((offer) => !verifiedOnly || offer.verified)
        .slice(0, limit);
      return jsonResult(offers);
    },
  );

  server.registerTool(
    "get_price_history",
    {
      description: "Read stored fare history for one route key.",
      inputSchema: z.object({
        profileId: z.number().int().positive(),
        routeKey: z.string().min(1),
        limit: z.number().int().min(1).max(200).default(50),
      }),
    },
    async ({ profileId, routeKey, limit }) =>
      jsonResult(listHistoricalOffers(profileId, routeKey, limit)),
  );

  return server;
}

void serveStdio(createServer);
console.error("flight-matrix MCP server running on stdio");
