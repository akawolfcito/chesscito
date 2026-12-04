const { spawnSync } = require("node:child_process");
const { rmSync } = require("node:fs");
const { join } = require("node:path");
const { validatePublicAppUrl, validateVercelBuild, validateLearnWebEnvironment } = require("./lib/build-env.cjs");

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

validateVercelBuild(process.env, join(__dirname, ".."));
validatePublicAppUrl(process.env);
const learnTraining = process.env.NEXT_PUBLIC_CHESSCITO_MODE === "learn" && process.env.CHESSCITO_LEARN_WEB_ENABLED === "1";
if (learnTraining) validateLearnWebEnvironment(process.env);

if (!process.argv.includes("--check")) {
  if (learnTraining) {
    run("pnpm", ["exec", "vite", "build", "--config", "vite.android.config.ts", "--mode", "web-learn-integrated"]);
  } else {
    // Remove generated files from a prior Learn build in this checkout.
    rmSync(join(__dirname, "../public/training"), { recursive: true, force: true });
  }
  run("pnpm", ["exec", "next", "build"]);
}
