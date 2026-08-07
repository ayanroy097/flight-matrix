import { NextResponse } from "next/server";
import { listOffers } from "@/lib/repository";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const profileId = Number(url.searchParams.get("profileId"));
  const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") ?? 100)));
  if (!Number.isInteger(profileId) || profileId <= 0) {
    return NextResponse.json({ error: "profileId is required" }, { status: 400 });
  }
  return NextResponse.json({ offers: listOffers(profileId, limit) });
}
