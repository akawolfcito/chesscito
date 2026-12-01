import { cosmeticJson, mutateCosmetic } from "@/lib/cosmetics/server";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  try { return await mutateCosmetic(req, false); }
  catch { return cosmeticJson({ error: "unavailable" }, 503); }
}
