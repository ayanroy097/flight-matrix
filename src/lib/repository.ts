import { createHash } from "node:crypto";
import { db } from "./db";
import type { Offer, SearchProfile, SearchProfileInput, SearchRun } from "./types";

function parseProfile(row: Record<string, unknown>): SearchProfile {
  return {
    id: Number(row.id),
    name: String(row.name),
    origin: String(row.origin),
    month: String(row.month),
    scope: row.scope as SearchProfile["scope"],
    minStayDays: Number(row.min_stay_days),
    maxStayDays: Number(row.max_stay_days),
    currency: String(row.currency),
    adults: Number(row.adults),
    cabins: JSON.parse(String(row.cabins_json)),
    allowOpenJaw: Boolean(row.allow_open_jaw),
    maxStops: row.max_stops == null ? null : Number(row.max_stops),
    maxDurationMinutes:
      row.max_duration_minutes == null ? null : Number(row.max_duration_minutes),
    budget: row.budget as SearchProfile["budget"],
    enabled: Boolean(row.enabled),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function parseOffer(row: Record<string, unknown>): Offer {
  return {
    id: Number(row.id),
    profileId: Number(row.profile_id),
    runId: Number(row.run_id),
    routeKey: String(row.route_key),
    cabin: row.cabin as Offer["cabin"],
    strategy: row.strategy as Offer["strategy"],
    outboundDate: String(row.outbound_date),
    returnDate: String(row.return_date),
    stayDays: Number(row.stay_days),
    arrivalAirport: String(row.arrival_airport),
    arrivalCity: row.arrival_city == null ? null : String(row.arrival_city),
    departureAirport: String(row.departure_airport),
    departureCity: row.departure_city == null ? null : String(row.departure_city),
    price: Number(row.price),
    currency: String(row.currency),
    airlines: JSON.parse(String(row.airlines_json)),
    outboundStops: row.outbound_stops == null ? null : Number(row.outbound_stops),
    inboundStops: row.inbound_stops == null ? null : Number(row.inbound_stops),
    outboundDurationMinutes:
      row.outbound_duration_minutes == null ? null : Number(row.outbound_duration_minutes),
    inboundDurationMinutes:
      row.inbound_duration_minutes == null ? null : Number(row.inbound_duration_minutes),
    mixedCabin: Boolean(row.mixed_cabin),
    verified: Boolean(row.verified),
    sourceUrl: row.source_url == null ? null : String(row.source_url),
    score: Number(row.score),
    raw: row.raw_json ? JSON.parse(String(row.raw_json)) : null,
    createdAt: String(row.created_at),
  };
}

export function upsertProfile(input: SearchProfileInput): SearchProfile {
  const database = db();
  database
    .prepare(`
      INSERT INTO search_profiles (
        name, origin, month, scope, min_stay_days, max_stay_days, currency,
        adults, cabins_json, allow_open_jaw, max_stops, max_duration_minutes,
        budget, enabled
      ) VALUES (
        @name, @origin, @month, @scope, @minStayDays, @maxStayDays, @currency,
        @adults, @cabinsJson, @allowOpenJaw, @maxStops, @maxDurationMinutes,
        @budget, @enabled
      )
      ON CONFLICT(name) DO UPDATE SET
        origin=excluded.origin,
        month=excluded.month,
        scope=excluded.scope,
        min_stay_days=excluded.min_stay_days,
        max_stay_days=excluded.max_stay_days,
        currency=excluded.currency,
        adults=excluded.adults,
        cabins_json=excluded.cabins_json,
        allow_open_jaw=excluded.allow_open_jaw,
        max_stops=excluded.max_stops,
        max_duration_minutes=excluded.max_duration_minutes,
        budget=excluded.budget,
        enabled=excluded.enabled,
        updated_at=CURRENT_TIMESTAMP
    `)
    .run({
      ...input,
      origin: input.origin.toUpperCase(),
      cabinsJson: JSON.stringify(input.cabins),
      allowOpenJaw: input.allowOpenJaw ? 1 : 0,
      enabled: input.enabled ? 1 : 0,
    });
  return getProfileByName(input.name)!;
}

export function listProfiles(): SearchProfile[] {
  return db()
    .prepare("SELECT * FROM search_profiles ORDER BY enabled DESC, updated_at DESC")
    .all()
    .map((row) => parseProfile(row as Record<string, unknown>));
}

export function getProfile(id: number): SearchProfile | null {
  const row = db().prepare("SELECT * FROM search_profiles WHERE id = ?").get(id);
  return row ? parseProfile(row as Record<string, unknown>) : null;
}

export function getProfileByName(name: string): SearchProfile | null {
  const row = db().prepare("SELECT * FROM search_profiles WHERE name = ?").get(name);
  return row ? parseProfile(row as Record<string, unknown>) : null;
}

export function createRun(profileId: number): SearchRun {
  const result = db()
    .prepare("INSERT INTO search_runs (profile_id, status) VALUES (?, 'running')")
    .run(profileId);
  return getRun(Number(result.lastInsertRowid))!;
}

export function getRun(id: number): SearchRun | null {
  const row = db().prepare("SELECT * FROM search_runs WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;
  return {
    id: Number(row.id),
    profileId: Number(row.profile_id),
    status: row.status as SearchRun["status"],
    startedAt: String(row.started_at),
    finishedAt: row.finished_at == null ? null : String(row.finished_at),
    providerRequests: Number(row.provider_requests),
    message: row.message == null ? null : String(row.message),
  };
}

export function finishRun(
  id: number,
  status: "success" | "failed",
  providerRequests: number,
  message: string | null = null,
): void {
  db()
    .prepare(`
      UPDATE search_runs
      SET status = ?, finished_at = CURRENT_TIMESTAMP, provider_requests = ?, message = ?
      WHERE id = ?
    `)
    .run(status, providerRequests, message, id);
}

export function saveOffers(offers: Offer[]): void {
  if (!offers.length) return;
  const database = db();
  const insert = database.prepare(`
    INSERT INTO offers (
      profile_id, run_id, route_key, cabin, strategy, outbound_date, return_date,
      stay_days, arrival_airport, arrival_city, departure_airport, departure_city,
      price, currency, airlines_json, outbound_stops, inbound_stops,
      outbound_duration_minutes, inbound_duration_minutes, mixed_cabin, verified,
      source_url, score, raw_json
    ) VALUES (
      @profileId, @runId, @routeKey, @cabin, @strategy, @outboundDate, @returnDate,
      @stayDays, @arrivalAirport, @arrivalCity, @departureAirport, @departureCity,
      @price, @currency, @airlinesJson, @outboundStops, @inboundStops,
      @outboundDurationMinutes, @inboundDurationMinutes, @mixedCabin, @verified,
      @sourceUrl, @score, @rawJson
    )
  `);
  const transaction = database.transaction((rows: Offer[]) => {
    for (const offer of rows) {
      insert.run({
        ...offer,
        airlinesJson: JSON.stringify(offer.airlines),
        mixedCabin: offer.mixedCabin ? 1 : 0,
        verified: offer.verified ? 1 : 0,
        rawJson: offer.raw == null ? null : JSON.stringify(offer.raw),
      });
    }
  });
  transaction(offers);
}

export function listOffers(profileId: number, limit = 100): Offer[] {
  return db()
    .prepare(`
      SELECT * FROM offers
      WHERE profile_id = ?
        AND run_id = (
          SELECT id FROM search_runs
          WHERE profile_id = ? AND status = 'success'
          ORDER BY id DESC LIMIT 1
        )
      ORDER BY cabin ASC, score ASC, price ASC
      LIMIT ?
    `)
    .all(profileId, profileId, limit)
    .map((row) => parseOffer(row as Record<string, unknown>));
}

export function listHistoricalOffers(profileId: number, routeKey: string, limit = 50): Offer[] {
  return db()
    .prepare(`
      SELECT * FROM offers
      WHERE profile_id = ? AND route_key = ?
      ORDER BY created_at DESC, id DESC
      LIMIT ?
    `)
    .all(profileId, routeKey, limit)
    .map((row) => parseOffer(row as Record<string, unknown>));
}

export function historicalLow(profileId: number, routeKey: string): number | null {
  const row = db()
    .prepare("SELECT MIN(price) AS min_price FROM offers WHERE profile_id = ? AND route_key = ?")
    .get(profileId, routeKey) as { min_price: number | null };
  return row.min_price == null ? null : Number(row.min_price);
}

export function cacheKey(params: Record<string, string | number | boolean>): string {
  const normalized = Object.entries(params)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${String(value)}`)
    .join("&");
  return createHash("sha256").update(normalized).digest("hex");
}

export function getCachedProviderResponse<T>(key: string): T | null {
  const row = db()
    .prepare("SELECT payload_json, expires_at_ms FROM provider_cache WHERE cache_key = ?")
    .get(key) as { payload_json: string; expires_at_ms: number } | undefined;
  if (!row) return null;
  if (row.expires_at_ms <= Date.now()) {
    db().prepare("DELETE FROM provider_cache WHERE cache_key = ?").run(key);
    return null;
  }
  return JSON.parse(row.payload_json) as T;
}

export function setCachedProviderResponse(
  key: string,
  payload: unknown,
  ttlMinutes: number,
): void {
  const now = Date.now();
  db()
    .prepare(`
      INSERT INTO provider_cache (cache_key, payload_json, created_at_ms, expires_at_ms)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(cache_key) DO UPDATE SET
        payload_json=excluded.payload_json,
        created_at_ms=excluded.created_at_ms,
        expires_at_ms=excluded.expires_at_ms
    `)
    .run(key, JSON.stringify(payload), now, now + ttlMinutes * 60_000);
}
