import { NextResponse } from "next/server";
import { listProfiles } from "@/lib/repository";
import { runSearch } from "@/lib/search-engine";

export const maxDuration = 300;

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!secret && process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "CRON_SECRET must be configured in production" },
      { status: 503 },
    );
  }

  const results = [];
  for (const profile of listProfiles().filter((item) => item.enabled)) {
    try {
      const result = await runSearch(profile);
      results.push({
        profileId: profile.id,
        name: profile.name,
        ok: true,
        offers: result.offers.length,
        providerRequests: result.providerRequests,
        warnings: result.warnings.length,
      });
    } catch (error) {
      results.push({
        profileId: profile.id,
        name: profile.name,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return NextResponse.json({ results });
}
