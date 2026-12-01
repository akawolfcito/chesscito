import { NextResponse } from "next/server";
import path from "node:path";
import sharp from "sharp";

export const runtime = "nodejs";

const SOURCES = {
  frame: "borde-tablero-chesscito1.png",
  light: "casilla-clara.png",
  dark: "casilla-oscura.png",
} as const;

// In-memory development cache only. No generated placeholders enter public/.
const previews = new Map<string, Promise<Buffer>>();

/** Temporary art is deliberately narrower than the general dev-surface gate:
 * placeholders are local-only, never available on hosted preview or production. */
export async function GET(
  _req: Request,
  { params }: { params: { asset: string } },
) {
  if (process.env.NODE_ENV !== "development" || process.env.VERCEL) {
    return new NextResponse("Not found", { status: 404 });
  }
  const match = /^(frame|light|dark)\.(png|webp|avif)$/.exec(params.asset);
  if (!match) return new NextResponse("Not found", { status: 404 });
  const [, name, extension] = match;
  const cacheKey = `${name}.${extension}`;
  let pending = previews.get(cacheKey);
  if (!pending) {
    const source = path.join(process.cwd(), "public/art/board", SOURCES[name as keyof typeof SOURCES]);
    const pipeline = sharp(source).tint(name === "light" ? "#c9ddff" : name === "dark" ? "#364c91" : "#718de0");
    pending = pipeline.toFormat(extension as "png" | "webp" | "avif").toBuffer();
    previews.set(cacheKey, pending);
  }
  try {
    const buffer = await pending;
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": `image/${extension}`,
        "Cache-Control": "private, max-age=300",
        "X-Cosmetic-Art": "local-placeholder",
      },
    });
  } catch {
    previews.delete(cacheKey);
    return new NextResponse("Preview unavailable", { status: 503 });
  }
}
