import assert from "node:assert/strict";
import test from "node:test";
import { fareScore } from "../src/lib/ranking";

test("lower fare scores better with equivalent itinerary quality", () => {
  const cheap = fareScore({ price: 50_000, stops: 1, durationMinutes: 1_100, mixedCabin: false });
  const expensive = fareScore({ price: 60_000, stops: 1, durationMinutes: 1_100, mixedCabin: false });
  assert.ok(cheap < expensive);
});

test("mixed cabin gets a material penalty", () => {
  const clean = fareScore({ price: 120_000, stops: 1, durationMinutes: 1_000, mixedCabin: false });
  const mixed = fareScore({ price: 120_000, stops: 1, durationMinutes: 1_000, mixedCabin: true });
  assert.ok(mixed > clean + 30_000);
});

test("unverified combinations receive a smaller confidence penalty", () => {
  const verified = fareScore({ price: 55_000, stops: 1, durationMinutes: 1_000, mixedCabin: false });
  const unverified = fareScore({ price: 55_000, stops: 1, durationMinutes: 1_000, mixedCabin: false, unverified: true });
  assert.ok(unverified > verified);
});
