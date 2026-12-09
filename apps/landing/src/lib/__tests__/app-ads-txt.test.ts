import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// AdMob crawls https://chesscito.com/app-ads.txt (the developer website in the
// Play listing) to authorise the Chesscito Learn app's inventory.
describe("public/app-ads.txt", () => {
  it("authorises exactly the Chesscito AdMob publisher", () => {
    const body = readFileSync(join(process.cwd(), "public/app-ads.txt"), "utf8");
    expect(body).toBe("google.com, pub-9719536972590457, DIRECT, f08c47fec0942fa0\n");
  });
});
