import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { getProfile } from "@/lib/repository";
import { runSearch } from "@/lib/search-engine";

export const maxDuration = 300;

const RequestSchema = z.object({ profileId: z.number().int().positive() });

export async function POST(request: Request) {
  try {
    const { profileId } = RequestSchema.parse(await request.json());
    const profile = getProfile(profileId);
    if (!profile) return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    const result = await runSearch(profile);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Search failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
