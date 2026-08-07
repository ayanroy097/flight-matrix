import { addDays, datesInMonth, stayPairs } from "./date";
import { config } from "./config";
import { airportByCode, airportsForScope } from "./airports";
import { fareScore, legPassesConstraints, rankCandidatePairs, rankOffers } from "./ranking";
import {
  createRun,
  finishRun,
  saveOffers,
} from "./repository";
import { notifyMeaningfulDrops } from "./notify";
import { itineraryMatchesCabin, SerpApiClient } from "./serpapi";
import type {
  Cabin,
  CandidatePair,
  DealCandidate,
  LegQuote,
  Offer,
  ProviderItinerary,
  SearchBudget,
  SearchProfile,
  SearchResult,
} from "./types";

const BUDGETS: Record<
  SearchBudget,
  {
    airports: number;
    scanEveryNthDay: number;
    scanChunkSize: number;
    sameCityVerifications: number;
    openJawVerifications: number;
    beamWidth: number;
    deepVerify: boolean;
    separateTicketFallbacks: number;
  }
> = {
  quick: {
    airports: 10,
    scanEveryNthDay: 2,
    scanChunkSize: 10,
    sameCityVerifications: 3,
    openJawVerifications: 4,
    beamWidth: 1,
    deepVerify: false,
    separateTicketFallbacks: 20,
  },
  balanced: {
    airports: 40,
    scanEveryNthDay: 1,
    scanChunkSize: 40,
    sameCityVerifications: 6,
    openJawVerifications: 8,
    beamWidth: 2,
    deepVerify: false,
    separateTicketFallbacks: 30,
  },
  exhaustive: {
    airports: 55,
    scanEveryNthDay: 1,
    scanChunkSize: 10,
    sameCityVerifications: 14,
    openJawVerifications: 18,
    beamWidth: 3,
    deepVerify: true,
    separateTicketFallbacks: 50,
  },
};

export async function runSearch(profile: SearchProfile): Promise<SearchResult> {
  const run = createRun(profile.id);
  const client = new SerpApiClient();
  const warnings: string[] = [];
  const offers: Offer[] = [];
  const settings = BUDGETS[profile.budget];

  try {
    for (const cabin of profile.cabins) {
      let deals: DealCandidate[] = [];
      try {
        deals = await client.discoverDeals(profile, cabin);
      } catch (error) {
        warnings.push(`Deal discovery (${cabin}) failed: ${errorMessage(error)}`);
      }

      const candidateAirports = chooseCandidateAirports(profile, deals, settings.airports);
      if (!candidateAirports.length) {
        warnings.push(`No candidate airports available for ${cabin}.`);
        continue;
      }

      const departureDates = chooseDepartureDates(profile, deals, settings.scanEveryNthDay);
      const returnDates = uniqueSorted(
        departureDates.flatMap((date) =>
          range(profile.minStayDays, profile.maxStayDays).map((days) => addDays(date, days)),
        ),
      );

      const outboundQuotes = await scanOutbounds(
        client,
        profile,
        cabin,
        candidateAirports,
        departureDates,
        settings.scanChunkSize,
        warnings,
      );
      const inboundQuotes = await scanInbounds(
        client,
        profile,
        cabin,
        candidateAirports,
        returnDates,
        settings.scanChunkSize,
        warnings,
      );

      const pairs = buildCandidatePairs(profile, cabin, outboundQuotes, inboundQuotes);
      const rankedPairs = rankCandidatePairs(pairs);

      const fallbackOffers = rankedPairs
        .slice(0, settings.separateTicketFallbacks)
        .map((pair) => pairToOffer(profile, run.id, pair));
      offers.push(...fallbackOffers);

      const sameCity = rankedPairs
        .filter((pair) => pair.arrivalAirport === pair.departureAirport)
        .slice(0, settings.sameCityVerifications);
      const openJaw = profile.allowOpenJaw
        ? rankedPairs
            .filter((pair) => pair.arrivalAirport !== pair.departureAirport)
            .slice(0, settings.openJawVerifications)
        : [];

      const verificationConcurrency = Math.min(2, config.searchConcurrency);
      const sameCityOffers = await mapWithConcurrency(
        sameCity,
        verificationConcurrency,
        async (pair): Promise<Offer | null> => {
          try {
            const verified = await client.searchRoundTrip({
              origin: profile.origin,
              destination: pair.arrivalAirport,
              outboundDate: pair.outboundDate,
              returnDate: pair.returnDate,
              cabin,
              currency: profile.currency,
              adults: profile.adults,
              deepSearch: settings.deepVerify,
            });
            return verifiedItineraryToOffer(
              profile,
              run.id,
              pair,
              chooseVerifiedItinerary(verified, cabin),
              "verified-roundtrip",
            );
          } catch (error) {
            warnings.push(`Round-trip verify ${pair.arrivalAirport}: ${errorMessage(error)}`);
            return null;
          }
        },
      );
      offers.push(...sameCityOffers.filter((offer): offer is Offer => offer !== null));

      const openJawOffers = await mapWithConcurrency(
        openJaw,
        verificationConcurrency,
        async (pair): Promise<Offer | null> => {
          try {
            const verified = await client.searchOpenJaw({
              origin: profile.origin,
              arrivalAirport: pair.arrivalAirport,
              departureAirport: pair.departureAirport,
              outboundDate: pair.outboundDate,
              returnDate: pair.returnDate,
              cabin,
              currency: profile.currency,
              adults: profile.adults,
              beamWidth: settings.beamWidth,
              deepSearch: settings.deepVerify,
            });
            return verifiedItineraryToOffer(
              profile,
              run.id,
              pair,
              chooseVerifiedItinerary(verified, cabin),
              "verified-open-jaw",
            );
          } catch (error) {
            warnings.push(
              `Open-jaw verify ${pair.arrivalAirport}/${pair.departureAirport}: ${errorMessage(error)}`,
            );
            return null;
          }
        },
      );
      offers.push(...openJawOffers.filter((offer): offer is Offer => offer !== null));
    }

    const deduped = dedupeOffers(rankOffers(offers));
    await notifyMeaningfulDrops(deduped).catch((error) => {
      warnings.push(`Notification failed: ${errorMessage(error)}`);
    });
    saveOffers(deduped);
    finishRun(run.id, "success", client.networkRequests, warnings.slice(0, 20).join("\n") || null);

    return {
      runId: run.id,
      offers: deduped,
      providerRequests: client.networkRequests,
      candidateAirports: uniqueSorted(deduped.flatMap((offer) => [offer.arrivalAirport, offer.departureAirport])),
      warnings,
    };
  } catch (error) {
    finishRun(run.id, "failed", client.networkRequests, errorMessage(error));
    throw error;
  }
}

function chooseCandidateAirports(
  profile: SearchProfile,
  deals: DealCandidate[],
  maxAirports: number,
): string[] {
  const dealCodes = deals.map((deal) => deal.airportCode.toUpperCase());
  const curatedCodes = airportsForScope(profile.scope).map((airport) => airport.code);
  return uniqueSortedStable([...dealCodes, ...curatedCodes]).slice(0, maxAirports);
}

function chooseDepartureDates(
  profile: SearchProfile,
  deals: DealCandidate[],
  everyNthDay: number,
): string[] {
  const monthDates = datesInMonth(profile.month).filter((_, index) => index % everyNthDay === 0);
  const dealDates = deals.map((deal) => deal.startDate);
  return uniqueSorted([...monthDates, ...dealDates]);
}

async function scanOutbounds(
  client: SerpApiClient,
  profile: SearchProfile,
  cabin: Cabin,
  candidateAirports: string[],
  departureDates: string[],
  scanChunkSize: number,
  warnings: string[],
): Promise<LegQuote[]> {
  const tasks = departureDates.flatMap((date) =>
    chunks(candidateAirports, scanChunkSize).map((airportChunk) => ({ date, airportChunk })),
  );
  const resultSets = await mapWithConcurrency(
    tasks,
    config.searchConcurrency,
    async ({ date, airportChunk }): Promise<LegQuote[]> => {
      try {
        const result = await client.searchOneWay({
          departureId: profile.origin,
          arrivalIds: airportChunk,
          date,
          cabin,
          currency: profile.currency,
          adults: profile.adults,
        });
        return result.itineraries.flatMap((itinerary) => {
          const destination = itinerary.segments.at(-1)?.to;
          if (!destination || !airportChunk.includes(destination)) return [];
          const quote = itineraryToLegQuote("outbound", date, destination, itinerary, cabin);
          return legPassesConstraints(quote, profile.maxStops, profile.maxDurationMinutes)
            ? [quote]
            : [];
        });
      } catch (error) {
        warnings.push(`Outbound scan ${date} (${cabin}): ${errorMessage(error)}`);
        return [];
      }
    },
  );
  return cheapestLegs(resultSets.flat());
}

async function scanInbounds(
  client: SerpApiClient,
  profile: SearchProfile,
  cabin: Cabin,
  candidateAirports: string[],
  returnDates: string[],
  scanChunkSize: number,
  warnings: string[],
): Promise<LegQuote[]> {
  const tasks = returnDates.flatMap((date) =>
    chunks(candidateAirports, scanChunkSize).map((airportChunk) => ({ date, airportChunk })),
  );
  const resultSets = await mapWithConcurrency(
    tasks,
    config.searchConcurrency,
    async ({ date, airportChunk }): Promise<LegQuote[]> => {
      try {
        const result = await client.searchOneWayFromMany({
          departureIds: airportChunk,
          arrivalId: profile.origin,
          date,
          cabin,
          currency: profile.currency,
          adults: profile.adults,
        });
        return result.itineraries.flatMap((itinerary) => {
          const departure = itinerary.segments.at(0)?.from;
          if (!departure || !airportChunk.includes(departure)) return [];
          const quote = itineraryToLegQuote("inbound", date, departure, itinerary, cabin);
          return legPassesConstraints(quote, profile.maxStops, profile.maxDurationMinutes)
            ? [quote]
            : [];
        });
      } catch (error) {
        warnings.push(`Inbound scan ${date} (${cabin}): ${errorMessage(error)}`);
        return [];
      }
    },
  );
  return cheapestLegs(resultSets.flat());
}

function itineraryToLegQuote(
  direction: LegQuote["direction"],
  date: string,
  airportCode: string,
  itinerary: ProviderItinerary,
  cabin: Cabin,
): LegQuote {
  return {
    direction,
    date,
    airportCode,
    price: itinerary.price,
    currency: itinerary.currency,
    stops: itinerary.stops,
    durationMinutes: itinerary.totalDurationMinutes,
    airlines: itinerary.airlines,
    mixedCabin: !itineraryMatchesCabin(itinerary, cabin),
    providerItinerary: itinerary,
  };
}

function cheapestLegs(quotes: LegQuote[]): LegQuote[] {
  const best = new Map<string, LegQuote>();
  for (const quote of quotes) {
    const key = `${quote.direction}|${quote.date}|${quote.airportCode}`;
    const previous = best.get(key);
    if (!previous || quote.price < previous.price) best.set(key, quote);
  }
  return [...best.values()];
}

export function buildCandidatePairs(
  profile: SearchProfile,
  cabin: Cabin,
  outboundQuotes: LegQuote[],
  inboundQuotes: LegQuote[],
): CandidatePair[] {
  const outboundByDate = groupBy(outboundQuotes, (quote) => quote.date);
  const inboundByDate = groupBy(inboundQuotes, (quote) => quote.date);
  const pairs: CandidatePair[] = [];

  for (const { outboundDate, returnDate, stayDays } of stayPairs(
    profile.month,
    profile.minStayDays,
    profile.maxStayDays,
  )) {
    const outs = outboundByDate.get(outboundDate) ?? [];
    const ins = inboundByDate.get(returnDate) ?? [];
    for (const outbound of outs) {
      for (const inbound of ins) {
        const openJaw = outbound.airportCode !== inbound.airportCode;
        if (openJaw && !profile.allowOpenJaw) continue;
        const theoreticalPrice = outbound.price + inbound.price;
        const totalDuration =
          outbound.durationMinutes != null && inbound.durationMinutes != null
            ? outbound.durationMinutes + inbound.durationMinutes
            : null;
        const score = fareScore({
          price: theoreticalPrice,
          stops: outbound.stops + inbound.stops,
          durationMinutes: totalDuration,
          mixedCabin: outbound.mixedCabin || inbound.mixedCabin,
          unverified: true,
        });
        pairs.push({
          cabin,
          outboundDate,
          returnDate,
          stayDays,
          arrivalAirport: outbound.airportCode,
          departureAirport: inbound.airportCode,
          theoreticalPrice,
          currency: outbound.currency,
          outbound,
          inbound,
          openJaw,
          score,
        });
      }
    }
  }
  return pairs;
}

function pairToOffer(profile: SearchProfile, runId: number, pair: CandidatePair): Offer {
  return {
    profileId: profile.id,
    runId,
    routeKey: routeKey(pair),
    cabin: pair.cabin,
    strategy: "separate-tickets",
    outboundDate: pair.outboundDate,
    returnDate: pair.returnDate,
    stayDays: pair.stayDays,
    arrivalAirport: pair.arrivalAirport,
    arrivalCity: airportByCode(pair.arrivalAirport)?.city ?? null,
    departureAirport: pair.departureAirport,
    departureCity: airportByCode(pair.departureAirport)?.city ?? null,
    price: pair.theoreticalPrice,
    currency: pair.currency,
    airlines: uniqueSortedStable([...pair.outbound.airlines, ...pair.inbound.airlines]),
    outboundStops: pair.outbound.stops,
    inboundStops: pair.inbound.stops,
    outboundDurationMinutes: pair.outbound.durationMinutes,
    inboundDurationMinutes: pair.inbound.durationMinutes,
    mixedCabin: pair.outbound.mixedCabin || pair.inbound.mixedCabin,
    verified: false,
    sourceUrl: pair.outbound.providerItinerary.sourceUrl ?? pair.inbound.providerItinerary.sourceUrl ?? null,
    score: pair.score,
    raw: {
      outbound: pair.outbound.providerItinerary.raw,
      inbound: pair.inbound.providerItinerary.raw,
    },
  };
}

function verifiedItineraryToOffer(
  profile: SearchProfile,
  runId: number,
  pair: CandidatePair,
  itinerary: ProviderItinerary | null,
  strategy: "verified-open-jaw" | "verified-roundtrip",
): Offer | null {
  if (!itinerary) return null;
  const mixedCabin =
    pair.outbound.mixedCabin || pair.inbound.mixedCabin || !itineraryMatchesCabin(itinerary, pair.cabin);
  const totalStops = pair.outbound.stops + pair.inbound.stops;
  const totalDuration =
    pair.outbound.durationMinutes != null && pair.inbound.durationMinutes != null
      ? pair.outbound.durationMinutes + pair.inbound.durationMinutes
      : itinerary.totalDurationMinutes;
  return {
    profileId: profile.id,
    runId,
    routeKey: routeKey(pair),
    cabin: pair.cabin,
    strategy,
    outboundDate: pair.outboundDate,
    returnDate: pair.returnDate,
    stayDays: pair.stayDays,
    arrivalAirport: pair.arrivalAirport,
    arrivalCity: airportByCode(pair.arrivalAirport)?.city ?? null,
    departureAirport: pair.departureAirport,
    departureCity: airportByCode(pair.departureAirport)?.city ?? null,
    price: itinerary.price,
    currency: itinerary.currency,
    airlines: uniqueSortedStable([
      ...pair.outbound.airlines,
      ...pair.inbound.airlines,
      ...itinerary.airlines,
    ]),
    outboundStops: pair.outbound.stops,
    inboundStops: pair.inbound.stops,
    outboundDurationMinutes: pair.outbound.durationMinutes,
    inboundDurationMinutes: pair.inbound.durationMinutes,
    mixedCabin,
    verified: true,
    sourceUrl: itinerary.sourceUrl ?? pair.outbound.providerItinerary.sourceUrl ?? null,
    score: fareScore({
      price: itinerary.price,
      stops: totalStops,
      durationMinutes: totalDuration,
      mixedCabin,
    }),
    raw: itinerary.raw,
  };
}

function chooseVerifiedItinerary(
  itineraries: ProviderItinerary[],
  cabin: Cabin,
): ProviderItinerary | null {
  if (!itineraries.length) return null;
  const exactCabin = itineraries.filter((itinerary) => itineraryMatchesCabin(itinerary, cabin));
  return (exactCabin.length ? exactCabin : itineraries).sort((a, b) => a.price - b.price)[0] ?? null;
}

function routeKey(pair: CandidatePair): string {
  return [
    pair.cabin,
    pair.outboundDate,
    pair.arrivalAirport,
    pair.returnDate,
    pair.departureAirport,
  ].join("|");
}

function dedupeOffers(offers: Offer[]): Offer[] {
  const best = new Map<string, Offer>();
  for (const offer of offers) {
    const key = `${offer.routeKey}|${offer.verified ? "verified" : "unverified"}`;
    const previous = best.get(key);
    if (!previous || offer.score < previous.score) best.set(key, offer);
  }
  return rankOffers([...best.values()]);
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const value = key(item);
    map.set(value, [...(map.get(value) ?? []), item]);
  }
  return map;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (!items.length) return [];
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      results[index] = await mapper(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

function chunks<T>(items: T[], size: number): T[][] {
  const output: T[][] = [];
  for (let index = 0; index < items.length; index += size) output.push(items.slice(index, index + size));
  return output;
}

function range(start: number, end: number): number[] {
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort();
}

function uniqueSortedStable(values: string[]): string[] {
  return [...new Set(values)];
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
