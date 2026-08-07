import type { CandidatePair, LegQuote, Offer } from "./types";

export function fareScore(args: {
  price: number;
  stops: number;
  durationMinutes: number | null;
  mixedCabin: boolean;
  unverified?: boolean;
}): number {
  const stopPenalty = args.stops * Math.max(250, args.price * 0.0125);
  const durationPenalty = args.durationMinutes
    ? Math.max(0, args.durationMinutes - 900) * Math.max(0.3, args.price / 100_000)
    : 0;
  const mixedCabinPenalty = args.mixedCabin ? args.price * 0.35 : 0;
  const unverifiedPenalty = args.unverified ? args.price * 0.04 : 0;
  return args.price + stopPenalty + durationPenalty + mixedCabinPenalty + unverifiedPenalty;
}

export function legPassesConstraints(
  leg: LegQuote,
  maxStops: number | null,
  maxDurationMinutes: number | null,
): boolean {
  if (maxStops != null && leg.stops > maxStops) return false;
  if (
    maxDurationMinutes != null &&
    leg.durationMinutes != null &&
    leg.durationMinutes > maxDurationMinutes
  ) {
    return false;
  }
  return true;
}

export function rankCandidatePairs(pairs: CandidatePair[]): CandidatePair[] {
  return [...pairs].sort((a, b) => a.score - b.score || a.theoreticalPrice - b.theoreticalPrice);
}

export function rankOffers(offers: Offer[]): Offer[] {
  return [...offers].sort((a, b) => {
    if (a.cabin !== b.cabin) return a.cabin.localeCompare(b.cabin);
    if (a.verified !== b.verified) return a.verified ? -1 : 1;
    return a.score - b.score || a.price - b.price;
  });
}
