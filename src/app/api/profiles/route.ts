import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { config } from "@/lib/config";
import { listProfiles, upsertProfile } from "@/lib/repository";
import { CABINS, SCOPES, SEARCH_BUDGETS } from "@/lib/types";

const ProfileSchema = z
  .object({
    name: z.string().min(1).max(120),
    origin: z.string().length(3),
    month: z.string().regex(/^\d{4}-\d{2}$/),
    scope: z.enum(SCOPES),
    minStayDays: z.number().int().min(1).max(90),
    maxStayDays: z.number().int().min(1).max(120),
    currency: z.string().length(3).default(config.defaultCurrency),
    adults: z.number().int().min(1).max(9).default(1),
    cabins: z.array(z.enum(CABINS)).min(1),
    allowOpenJaw: z.boolean().default(true),
    maxStops: z.number().int().min(0).max(4).nullable().default(2),
    maxDurationMinutes: z.number().int().min(60).max(4_000).nullable().default(1_800),
    budget: z.enum(SEARCH_BUDGETS).default("balanced"),
    enabled: z.boolean().default(true),
  })
  .refine((value) => value.maxStayDays >= value.minStayDays, {
    message: "Maximum stay must be greater than or equal to minimum stay.",
    path: ["maxStayDays"],
  });

export async function GET() {
  return NextResponse.json({ profiles: listProfiles() });
}

export async function POST(request: Request) {
  try {
    const input = ProfileSchema.parse(await request.json());
    const profile = upsertProfile({
      ...input,
      origin: input.origin.toUpperCase(),
      currency: input.currency.toUpperCase(),
    });
    return NextResponse.json({ profile });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid profile";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
