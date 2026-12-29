import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { mirrorToLanding } from "../landing-mirror";
import { SHARED_LANDING_ASSETS } from "../shared-landing-assets";

const shared = SHARED_LANDING_ASSETS[0];
let dir: string;
const root = (app: string) => path.join(dir, app);

async function writeSource(content: string) {
  for (const extension of ["png", "webp", "avif"]) {
    const file = path.join(root("web"), "public", `${shared}.${extension}`);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, content);
  }
}

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "landing-mirror-"));
});
afterEach(() => fs.rm(dir, { recursive: true, force: true }));

describe("mirrorToLanding", () => {
  it("copies the whole triplet of a shared image", async () => {
    await writeSource("new art");
    const result = await mirrorToLanding(shared, root);
    expect(result?.ok && result.files).toHaveLength(3);
    const copy = path.join(root("landing"), "public", `${shared}.webp`);
    expect(await fs.readFile(copy, "utf8")).toBe("new art");
  });

  it("ignores an image the landing does not show", async () => {
    expect(await mirrorToLanding("/art/hub/portal-chesscito-normal", root)).toBeNull();
    expect(await fs.readdir(dir)).toEqual([]);
  });

  it("reports a failed copy instead of throwing", async () => {
    expect(await mirrorToLanding(shared, root)).toMatchObject({ ok: false });
  });
});
