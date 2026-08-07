import { config, requireSerpApiKey } from "./config";
import { countryMatchesScope } from "./regions";
import {
  cacheKey,
  getCachedProviderResponse,
  setCachedProviderResponse,
} from "./repository";
import type {
  Cabin,
  DealCandidate,
  ProviderFlightSegment,
  ProviderItinerary,
  SearchProfile,
} from "./types";
import { monthBounds } from "./date";

const ENDPOINT = "https://serpapi.com/search.json";
const GOOGLE_FLIGHTS_MULTI_AIRPORT_LIMIT = 7;

const TRAVEL_CLASS: Record<Cabin, number> = {
  economy: 1,
  business: 3,
};

type SerpFlight = {
  departure_airport?: { name?: string; id?: string; time?: string };
  arrival_airport?: { name?: string; id?: string; time?: string };
  duration?: number;
  airline?: string;
  flight_number?: string;
  travel_class?: string;
};

type SerpFlightGroup = {
  flights?: SerpFlight[];
  total_duration?: number;
  price?: number;
  departure_token?: string;
  booking_token?: string;
  type?: string;
};

type FlightsResponse = {
  best_flights?: SerpFlightGroup[];
  other_flights?: SerpFlightGroup[];
  price_insights?: {
    lowest_price?: number;
    price_level?: string;
    typical_price_range?: number[];
    price_history?: Array<[number, number]>;
  };
  search_metadata?: { status?: string; google_flights_url?: string };
  error?: string;
};

type DealsResponse = {
  deals?: Array<{
    name?: string;
    country?: string;
    price?: number;
    average_price?: number;
    discount_percentage?: number;
    start_date?: string;
    end_date?: string;
    departure_airport_code?: string;
    arrival_airport_code?: string;
    stops?: number;
    airline?: string;
    flight_link?: string;
    serpapi_flight_link?: string;
  }>;
  search_metadata?: { status?: string };
  error?: string;
};

export type ExactSearchResult = {
  itineraries: ProviderItinerary[];
  priceInsights: FlightsResponse["price_insights"] | null;
};

export class SerpApiClient {
  networkRequests = 0;

  private async request<T>(params: Record<string, string | number | boolean>): Promise<T> {
    const key = cacheKey(params);
    const cached = getCachedProviderResponse<T>(key);
    if (cached) return cached;

    const url = new URL(ENDPOINT);
    for (const [name, value] of Object.entries(params)) {
      url.searchParams.set(name, String(value));
    }
    url.searchParams.set("api_key", requireSerpApiKey());

    const requestNumber = ++this.networkRequests;
    const startedAt = Date.now();
    const label = [
      String(params.engine ?? "request"),
      params.type == null ? null : `type=${String(params.type)}`,
      params.outbound_date == null ? null : `out=${String(params.outbound_date)}`,
      params.return_date == null ? null : `return=${String(params.return_date)}`,
      params.travel_class == null ? null : `class=${String(params.travel_class)}`,
      params.departure_id == null ? null : `from=${String(params.departure_id)}`,
      params.arrival_id == null ? null : `to=${String(params.arrival_id)}`,
    ]
      .filter(Boolean)
      .join(" ");
    console.info(`[serpapi] -> #${requestNumber} ${label}`);

    let response: Response;
    try {
      response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(45_000),
      });
    } catch (error) {
      console.error(
        `[serpapi] !! #${requestNumber} failed after ${Date.now() - startedAt}ms: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw error;
    }

    console.info(
      `[serpapi] <- #${requestNumber} status=${response.status} ${Date.now() - startedAt}ms`,
    );

    if (!response.ok) {
      throw new Error(`SerpApi ${response.status}: ${await response.text()}`);
    }
    const payload = (await response.json()) as T & { error?: string };
    if (payload.error) throw new Error(`SerpApi: ${payload.error}`);

    setCachedProviderResponse(key, payload, config.providerCacheTtlMinutes);
    return payload;
  }

  async discoverDeals(profile: SearchProfile, cabin: Cabin): Promise<DealCandidate[]> {
    const { first, last } = monthBounds(profile.month);
    const result = await this.request<DealsResponse>({
      engine: "google_flights_deals",
      departure_id: profile.origin,
      outbound_date: `${first},${last}`,
      trip_length: `${profile.minStayDays},${profile.maxStayDays}`,
      travel_class: TRAVEL_CLASS[cabin],
      currency: profile.currency,
      adults: profile.adults,
      gl: config.serpApiGl,
      hl: config.serpApiHl,
    });

    return (result.deals ?? [])
      .filter((deal) =>
        Boolean(
          deal.country &&
            deal.arrival_airport_code &&
            deal.start_date &&
            deal.end_date &&
            Number.isFinite(deal.price) &&
            countryMatchesScope(deal.country, profile.scope),
        ),
      )
      .map((deal) => ({
        destinationName: deal.name ?? deal.arrival_airport_code!,
        country: deal.country!,
        airportCode: deal.arrival_airport_code!.toUpperCase(),
        startDate: deal.start_date!,
        endDate: deal.end_date!,
        price: Number(deal.price),
        averagePrice: deal.average_price == null ? null : Number(deal.average_price),
        discountPercentage:
          deal.discount_percentage == null ? null : Number(deal.discount_percentage),
        stops: deal.stops == null ? null : Number(deal.stops),
        airline: deal.airline ?? null,
        sourceUrl: deal.flight_link ?? deal.serpapi_flight_link ?? null,
      }))
      .sort((a, b) => a.price - b.price);
  }

  async searchOneWay(args: {
    departureId: string;
    arrivalIds: string[];
    date: string;
    cabin: Cabin;
    currency: string;
    adults: number;
    deepSearch?: boolean;
  }): Promise<ExactSearchResult> {
    return this.searchOneWayBatches({
      departureIds: [args.departureId],
      arrivalIds: args.arrivalIds,
      date: args.date,
      cabin: args.cabin,
      currency: args.currency,
      adults: args.adults,
    });
  }

  async searchOneWayFromMany(args: {
    departureIds: string[];
    arrivalId: string;
    date: string;
    cabin: Cabin;
    currency: string;
    adults: number;
    deepSearch?: boolean;
  }): Promise<ExactSearchResult> {
    return this.searchOneWayBatches({
      departureIds: args.departureIds,
      arrivalIds: [args.arrivalId],
      date: args.date,
      cabin: args.cabin,
      currency: args.currency,
      adults: args.adults,
    });
  }

  private async searchOneWayBatches(args: {
    departureIds: string[];
    arrivalIds: string[];
    date: string;
    cabin: Cabin;
    currency: string;
    adults: number;
  }): Promise<ExactSearchResult> {
    if (!args.departureIds.length || !args.arrivalIds.length) {
      return { itineraries: [], priceInsights: null };
    }

    const departureBatches = chunkAirportIds(args.departureIds);
    const arrivalBatches = chunkAirportIds(args.arrivalIds);
    const itineraries: ProviderItinerary[] = [];
    let priceInsights: FlightsResponse["price_insights"] | null = null;

    // Keep batching sequential inside one logical scan. The search engine already
    // runs several dates concurrently, so this avoids multiplying concurrency
    // when a profile contains more than Google's seven-airport UI limit.
    for (const departureIds of departureBatches) {
      for (const arrivalIds of arrivalBatches) {
        try {
          const result = await this.request<FlightsResponse>({
            engine: "google_flights",
            type: 2,
            departure_id: departureIds.join(","),
            arrival_id: arrivalIds.join(","),
            outbound_date: args.date,
            travel_class: TRAVEL_CLASS[args.cabin],
            currency: args.currency,
            adults: args.adults,
            sort_by: 2,
            show_hidden: true,
            gl: config.serpApiGl,
            hl: config.serpApiHl,
          });
          itineraries.push(...normalizeFlightGroups(result, args.currency));
          priceInsights ??= result.price_insights ?? null;
        } catch (error) {
          if (isNoFlightsResult(error)) continue;
          throw error;
        }
      }
    }

    return {
      itineraries: dedupeProviderItineraries(itineraries),
      priceInsights,
    };
  }

  async searchRoundTrip(args: {
    origin: string;
    destination: string;
    outboundDate: string;
    returnDate: string;
    cabin: Cabin;
    currency: string;
    adults: number;
    deepSearch?: boolean;
  }): Promise<ProviderItinerary[]> {
    const baseParams = {
      engine: "google_flights",
      type: 1,
      departure_id: args.origin,
      arrival_id: args.destination,
      outbound_date: args.outboundDate,
      return_date: args.returnDate,
      travel_class: TRAVEL_CLASS[args.cabin],
      currency: args.currency,
      adults: args.adults,
      deep_search: Boolean(args.deepSearch),
      show_hidden: true,
      gl: config.serpApiGl,
      hl: config.serpApiHl,
    } as const;

    const first = await this.request<FlightsResponse>(baseParams);
    const outboundChoices = normalizeFlightGroups(first, args.currency).slice(0, 2);
    const complete: ProviderItinerary[] = [];
    for (const outbound of outboundChoices) {
      if (!outbound.departureToken) continue;
      const second = await this.request<FlightsResponse>({
        ...baseParams,
        departure_token: outbound.departureToken,
      });
      complete.push(...normalizeFlightGroups(second, args.currency));
    }
    return complete.sort((a, b) => a.price - b.price);
  }

  async searchOpenJaw(args: {
    origin: string;
    arrivalAirport: string;
    departureAirport: string;
    outboundDate: string;
    returnDate: string;
    cabin: Cabin;
    currency: string;
    adults: number;
    beamWidth?: number;
    deepSearch?: boolean;
  }): Promise<ProviderItinerary[]> {
    const itinerary = JSON.stringify([
      {
        departure_id: args.origin,
        arrival_id: args.arrivalAirport,
        date: args.outboundDate,
      },
      {
        departure_id: args.departureAirport,
        arrival_id: args.origin,
        date: args.returnDate,
      },
    ]);
    const baseParams = {
      engine: "google_flights",
      type: 3,
      multi_city_json: itinerary,
      travel_class: TRAVEL_CLASS[args.cabin],
      currency: args.currency,
      adults: args.adults,
      show_hidden: true,
      gl: config.serpApiGl,
      hl: config.serpApiHl,
    } as const;

    const first = await this.request<FlightsResponse>(baseParams);
    const outboundChoices = normalizeFlightGroups(first, args.currency).slice(
      0,
      args.beamWidth ?? 2,
    );
    const complete: ProviderItinerary[] = [];

    for (const outbound of outboundChoices) {
      if (!outbound.departureToken) continue;
      const second = await this.request<FlightsResponse>({
        ...baseParams,
        departure_token: outbound.departureToken,
      });
      complete.push(...normalizeFlightGroups(second, args.currency));
    }

    return complete.sort((a, b) => a.price - b.price);
  }
}

function chunkAirportIds(ids: string[]): string[][] {
  const normalized = [...new Set(ids.map((id) => id.trim().toUpperCase()).filter(Boolean))];
  const batches: string[][] = [];
  for (let index = 0; index < normalized.length; index += GOOGLE_FLIGHTS_MULTI_AIRPORT_LIMIT) {
    batches.push(normalized.slice(index, index + GOOGLE_FLIGHTS_MULTI_AIRPORT_LIMIT));
  }
  return batches;
}

function isNoFlightsResult(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message.toLowerCase().includes("google flights hasn't returned any results")
  );
}

function dedupeProviderItineraries(itineraries: ProviderItinerary[]): ProviderItinerary[] {
  const best = new Map<string, ProviderItinerary>();
  for (const itinerary of itineraries) {
    const first = itinerary.segments.at(0);
    const last = itinerary.segments.at(-1);
    const key = [
      first?.from ?? "",
      last?.to ?? "",
      itinerary.price,
      itinerary.airlines.join("+"),
      itinerary.totalDurationMinutes ?? "",
    ].join("|");
    if (!best.has(key)) best.set(key, itinerary);
  }
  return [...best.values()].sort((a, b) => a.price - b.price);
}

function normalizeFlightGroups(
  response: FlightsResponse,
  currency: string,
): ProviderItinerary[] {
  const groups = [...(response.best_flights ?? []), ...(response.other_flights ?? [])];
  return groups
    .filter((group) => Number.isFinite(group.price) && (group.flights?.length ?? 0) > 0)
    .map((group) => {
      const segments = (group.flights ?? []).map(normalizeSegment);
      const airlines = [...new Set(segments.map((segment) => segment.airline).filter(Boolean))] as string[];
      return {
        price: Number(group.price),
        currency,
        totalDurationMinutes:
          group.total_duration == null ? null : Number(group.total_duration),
        stops: Math.max(0, segments.length - 1),
        airlines,
        segments,
        departureToken: group.departure_token,
        bookingToken: group.booking_token,
        sourceUrl: response.search_metadata?.google_flights_url,
        raw: group,
      } satisfies ProviderItinerary;
    });
}

function normalizeSegment(segment: SerpFlight): ProviderFlightSegment {
  return {
    from: segment.departure_airport?.id ?? "",
    fromName: segment.departure_airport?.name,
    to: segment.arrival_airport?.id ?? "",
    toName: segment.arrival_airport?.name,
    departureTime: segment.departure_airport?.time,
    arrivalTime: segment.arrival_airport?.time,
    durationMinutes: segment.duration,
    airline: segment.airline,
    flightNumber: segment.flight_number,
    travelClass: segment.travel_class,
  };
}

export function itineraryMatchesCabin(itinerary: ProviderItinerary, cabin: Cabin): boolean {
  const expected = cabin === "business" ? "business" : "economy";
  return itinerary.segments.every((segment) =>
    (segment.travelClass ?? "").toLowerCase().includes(expected),
  );
}
