import assert from "node:assert/strict";
import test from "node:test";
import { buildCandidatePairs } from "../src/lib/search-engine";
import type { LegQuote, SearchProfile } from "../src/lib/types";

const profile: SearchProfile = {
  id: 1,
  name: "test",
  origin: "BLR",
  month: "2026-11",
  scope: "western-central-europe",
  minStayDays: 10,
  maxStayDays: 15,
  currency: "INR",
  adults: 1,
  cabins: ["economy"],
  allowOpenJaw: true,
  maxStops: 2,
  maxDurationMinutes: 1800,
  budget: "balanced",
  enabled: true,
  createdAt: "",
  updatedAt: "",
};

function quote(direction: LegQuote["direction"], date: string, airportCode: string, price: number): LegQuote {
  return {
    direction,
    date,
    airportCode,
    price,
    currency: "INR",
    stops: 1,
    durationMinutes: 900,
    airlines: ["Example Air"],
    mixedCabin: false,
    providerItinerary: {
      price,
      currency: "INR",
      totalDurationMinutes: 900,
      stops: 1,
      airlines: ["Example Air"],
      segments: [],
    },
  };
}

test("candidate pairing supports different arrival and departure gateways", () => {
  const pairs = buildCandidatePairs(
    profile,
    "economy",
    [quote("outbound", "2026-11-10", "MAD", 30_000)],
    [quote("inbound", "2026-11-23", "BCN", 28_000)],
  );
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].arrivalAirport, "MAD");
  assert.equal(pairs[0].departureAirport, "BCN");
  assert.equal(pairs[0].stayDays, 13);
  assert.equal(pairs[0].theoreticalPrice, 58_000);
  assert.equal(pairs[0].openJaw, true);
});
