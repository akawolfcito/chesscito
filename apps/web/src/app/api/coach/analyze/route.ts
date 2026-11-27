import { NextResponse } from "next/server";
import { COACH_AI_ENABLED } from "@/lib/coach/availability";

export async function POST(req: Request) {
  if (!COACH_AI_ENABLED) {
    return NextResponse.json(
      { error: "coach_paused" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { analyzeCoachGame } = await import("./analyze-handler");
  return analyzeCoachGame(req);
}
