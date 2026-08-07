import { NextResponse } from "next/server";
import { listHistoricalOffers } from "@/lib/repository";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const profileId = Number(url.searchParams.get("profileId"));
  const routeKey = url.searchParams.get("routeKey") ?? "";
  const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") ?? 50)));
  if (!Number.isInteger(profileId) || profileId <= 0 || !routeKey) {
    return NextResponse.json({ error: "profileId and routeKey are required" }, { status: 400 });
  }
  return NextResponse.json({ history: listHistoricalOffers(profileId, routeKey, limit) });
}
