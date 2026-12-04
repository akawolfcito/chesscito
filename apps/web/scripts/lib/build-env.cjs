const { readdirSync } = require("node:fs");
const { join } = require("node:path");

function validatePublicAppUrl(env) {
  const value = env.NEXT_PUBLIC_APP_URL;
  if (!value) return;

  let url;
  try {
    url = new URL(value);
  } catch {
    // Report the variable name without exposing its value.
  }
  if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("NEXT_PUBLIC_APP_URL must be an absolute HTTP(S) URL without credentials, or be omitted.");
  }
}

function validateVercelBuild(env, appDirectory) {
  if (!env.VERCEL_ENV) return;

  for (const [name, directory] of [["repository root", join(appDirectory, "../..")], ["apps/web", appDirectory]]) {
    if (readdirSync(directory).some((file) => /^\.env(?:\.|$)/.test(file) && !/\.(?:example|template)$/.test(file))) {
      throw new Error(`Local dotenv files found in ${name}. Build from a clean source export with Vercel environment variables.`);
    }
  }

  if (env.VERCEL_ENV === "preview" &&
      env.NEXT_PUBLIC_CHESSCITO_MODE === "learn" && env.CHESSCITO_LEARN_WEB_ENABLED === "1") {
    const required = [
      "CHESSCITO_WEB_SUPABASE_PROJECT_REF",
      "CHESSCITO_WEB_SUPABASE_URL",
      "CHESSCITO_WEB_SUPABASE_PUBLISHABLE_KEY",
    ];
    const missing = required.filter((name) => !env[name]?.trim());
    if (missing.length) throw new Error(`Missing Learn Preview environment variables: ${missing.join(", ")}.`);
  }
}

function validateLearnWebEnvironment(env) {
  const publisher = env.CHESSCITO_WEB_H5_TEST_PUBLISHER?.trim();
  if (publisher && !/^ca-pub-[0-9]{16}$/.test(publisher)) {
    throw new Error("CHESSCITO_WEB_H5_TEST_PUBLISHER must be a valid public publisher ID.");
  }

  const origin = env.CHESSCITO_WEB_SUPABASE_URL?.trim();
  const project = env.CHESSCITO_WEB_SUPABASE_PROJECT_REF?.trim();
  const key = env.CHESSCITO_WEB_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!origin && !project && !key) return;

  if (project !== "zqzgtkdwhoammgcdoysl" ||
      origin !== `https://${project}.supabase.co` ||
      origin === env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "") ||
      origin === env.SUPABASE_URL?.trim().replace(/\/$/, "") ||
      !key || !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key)) {
    throw new Error("Learn Web requires the approved project reference, its HTTPS origin, and its publishable key.");
  }
}

module.exports = { validatePublicAppUrl, validateVercelBuild, validateLearnWebEnvironment };
