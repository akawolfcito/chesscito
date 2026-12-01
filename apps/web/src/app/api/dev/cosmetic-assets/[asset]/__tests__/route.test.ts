import { afterEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { GET } from "../route";

const request = new Request("http://localhost:3000/api/dev/cosmetic-assets/frame.png");
afterEach(() => vi.unstubAllEnvs());

describe("local cosmetic placeholder assets", () => {
  it.each(["production", "test"])("does not serve placeholder images in %s", async (environment) => {
    vi.stubEnv("NODE_ENV", environment);
    vi.stubEnv("VERCEL", "");
    expect((await GET(request, { params: { asset: "frame.png" } })).status).toBe(404);
  });

  it("does not serve placeholders on hosted preview even with a development environment", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL", "1");
    expect((await GET(request, { params: { asset: "frame.png" } })).status).toBe(404);
  });

  it("only accepts the three fixed asset names and supported formats", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL", "");
    for (const asset of ["../frame.png", "piece.png", "frame.svg", "toString.png"]) {
      expect((await GET(request, { params: { asset } })).status).toBe(404);
    }
  });

  it.each(["png", "webp", "avif"])("generates %s frame locally preserving alpha and exact dimensions", async (format) => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL", "");
    const response = await GET(request, { params: { asset: `frame.${format}` } });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(`image/${format}`);
    expect(response.headers.get("x-cosmetic-art")).toBe("local-placeholder");
    const metadata = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    expect(metadata.width).toBe(1024);
    expect(metadata.height).toBe(1012);
    expect(metadata.hasAlpha).toBe(true);
  });

  it.each(["light", "dark"])("preserves the %s tile geometry", async (name) => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL", "");
    const response = await GET(request, { params: { asset: `${name}.png` } });
    const metadata = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    expect(metadata.width).toBe(90);
    expect(metadata.height).toBe(90);
  });
});
