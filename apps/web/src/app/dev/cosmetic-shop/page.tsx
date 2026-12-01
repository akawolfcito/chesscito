import { notFound } from "next/navigation";
import { CosmeticShopFixture, type FixtureScenario } from "./fixture";

export const dynamic = "force-dynamic";

/** In-memory UI demonstration only. Never available on a hosted deployment. */
export default function CosmeticShopFixturePage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  if (process.env.NODE_ENV !== "development" || process.env.VERCEL) notFound();
  const input = searchParams.scenario;
  const scenario: FixtureScenario = input === "insufficient" || input === "unavailable" || input === "placeholder" ? input : "purchase";
  return <CosmeticShopFixture scenario={scenario} />;
}
