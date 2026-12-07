import { execSync } from "node:child_process";
import { describe, expect, it } from "vitest";

// Full-screen surfaces close with the X (founder decision, 2026-12-07).
// The back arrow survives only where the right edge is already taken
// (Exercises: account; Arena match: timer, Peones, quit confirm) and on
// server-rendered fallbacks that show no control at all.
const ALLOWED = [
  "src/app/[locale]/coach/[gameId]/page.tsx",
  "src/components/arena/arena-hud.tsx",
  "src/components/exercises/exercises-screen.tsx",
];

describe("back-control header", () => {
  it("is used only by the allowed surfaces", () => {
    const out = execSync(
      "grep -rl --include=*.tsx 'variant=\"back-control\"' src || true",
      { cwd: process.cwd(), encoding: "utf8" },
    );
    const users = out
      .split("\n")
      .filter(Boolean)
      .filter((f) => !f.includes("__tests__") && !f.endsWith("ui/contextual-header.tsx"))
      .sort();
    expect(users).toEqual(ALLOWED);
  });
});
