import { listProfiles } from "../lib/repository";
import { runSearch } from "../lib/search-engine";

const profiles = listProfiles().filter((profile) => profile.enabled);
if (!profiles.length) {
  console.log("No enabled profiles. Run `npm run seed` or create one in the dashboard.");
  process.exit(0);
}

let failed = 0;
for (const profile of profiles) {
  try {
    console.log(`Refreshing ${profile.name}...`);
    const result = await runSearch(profile);
    console.log(`  ${result.offers.length} offers, ${result.providerRequests} live provider requests`);
  } catch (error) {
    failed += 1;
    console.error(`  FAILED: ${error instanceof Error ? error.message : String(error)}`);
  }
}

if (failed) process.exitCode = 1;
