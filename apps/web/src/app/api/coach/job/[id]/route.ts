import { NextResponse } from "next/server";
import { getRedis } from "@/lib/server/redis";
import { isAddress } from "viem";
import { REDIS_KEYS } from "@/lib/coach/redis-keys";
import { COACH_AI_ENABLED } from "@/lib/coach/availability";
import type { JobStatus } from "@/lib/coach/types";
import { createLogger } from "@/lib/server/logger";
import { recordRedisUsage } from "@/lib/server/redis-observability";
import { UUID_RE } from "@/lib/coach/game-persistence";

const log = createLogger({ route: "/api/coach/job/[id]" });

function pollAttempt(request: Request): number | undefined {
  const value = Number.parseInt(request.headers.get("x-chesscito-poll-attempt") ?? "", 10);
  return Number.isSafeInteger(value) && value > 0 && value <= 100 ? value : undefined;
}

export async function GET(req: Request, { params }: { params: { id: string } }) {
  if (!COACH_AI_ENABLED) {
    // Existing clients stop polling when they receive a terminal job status.
    return NextResponse.json(
      { status: "failed", error: "coach_paused", reason: "Coach is paused" },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const { enforceOrigin } = await import("@/lib/server/demo-signing");
  try {
    enforceOrigin(req);
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const jobId = params.id;
  if (!jobId) return NextResponse.json({ error: "Missing job ID" }, { status: 400 });

  const url = new URL(req.url);
  const wallet = url.searchParams.get("wallet")?.toLowerCase();
  if (!wallet || !isAddress(wallet)) {
    return NextResponse.json({ error: "Missing or invalid wallet" }, { status: 400 });
  }

  const job = await getRedis().get<JobStatus & { wallet?: string; gameId?: string }>(REDIS_KEYS.job(jobId));
  if (!job) {
    recordRedisUsage(log, {
      redis_feature: "coach_analyze",
      redis_logical_operation: "job_poll",
      endpoint: "/api/coach/job/[id]",
      redis_estimated_commands: 1,
      cache_result: "miss",
      poll_reason: "job_status",
      poll_attempt: pollAttempt(req),
      poll_terminal: "not_ready",
    });
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  // Match the public wallet/game index; never expose malformed internal jobs.
  if (typeof job.wallet !== "string" || job.wallet.toLowerCase() !== wallet || typeof job.gameId !== "string" || !UUID_RE.test(job.gameId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  recordRedisUsage(log, {
    redis_feature: "coach_analyze",
    redis_logical_operation: "job_poll",
    endpoint: "/api/coach/job/[id]",
    redis_estimated_commands: 1,
    cache_result: "hit",
    poll_reason: "job_status",
    poll_attempt: pollAttempt(req),
    poll_terminal: job.status === "ready" ? "ready" : job.status === "failed" ? "failed" : "not_ready",
  });
  // Never expose owner metadata or arbitrary internal provider diagnostics.
  const payload = job.status === "ready" ? { status: "ready", response: job.response }
    : job.status === "failed" ? { status: "failed", reason: "Analysis failed, please retry" }
    : { status: "pending" };
  return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
}
