import { cosmeticGuard, cosmeticJson, readCosmeticCatalog } from "@/lib/cosmetics/server";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  try {
    const guard = await cosmeticGuard(req, false);
    if (guard) return guard;
    return await readCosmeticCatalog();
  } catch { return cosmeticJson({ error: "unavailable" }, 503); }
}
