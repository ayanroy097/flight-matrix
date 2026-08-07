import { getProfile, getProfileByName } from "../lib/repository";
import { runSearch } from "../lib/search-engine";

const selector = process.argv.slice(2).join(" ").trim();
const profile = selector
  ? /^\d+$/.test(selector)
    ? getProfile(Number(selector))
    : getProfileByName(selector)
  : getProfileByName("BLR Europe November 2026");

if (!profile) {
  console.error("Profile not found. Run `npm run seed` first, or pass a profile id/name.");
  process.exit(1);
}

console.log(`Searching: ${profile.name}`);
const result = await runSearch(profile);
console.log(`Provider requests: ${result.providerRequests}`);
console.log(`Candidate airports: ${result.candidateAirports.join(", ")}`);
if (result.warnings.length) {
  console.warn(`Warnings (${result.warnings.length}):`);
  for (const warning of result.warnings.slice(0, 10)) console.warn(`- ${warning}`);
}

for (const cabin of profile.cabins) {
  console.log(`\n${cabin.toUpperCase()}`);
  const offers = result.offers.filter((offer) => offer.cabin === cabin).slice(0, 15);
  console.table(
    offers.map((offer) => ({
      fare: `${offer.currency} ${Math.round(offer.price)}`,
      outbound: `${profile.origin}→${offer.arrivalAirport}`,
      inbound: `${offer.departureAirport}→${profile.origin}`,
      dates: `${offer.outboundDate} / ${offer.returnDate}`,
      days: offer.stayDays,
      verified: offer.verified,
      strategy: offer.strategy,
      airlines: offer.airlines.join(", "),
    })),
  );
}
