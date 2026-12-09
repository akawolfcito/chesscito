#!/usr/bin/env node
/** Local debug APK only. No release key, production environment or installation.
 * Requires installed dependencies, JDK 21, Android SDK 36 and cached Gradle deps.
 * Run from the repository: node apps/web/scripts/build-android-qa.mjs
 * --reuse-web is for an already verified, current build:android:web output.
 * --google builds with the explicitly supplied public Learn QA configuration.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const app = fileURLToPath(new URL("../", import.meta.url));
const repo = path.resolve(app, "../..");
const args = process.argv.slice(2);
const google = args.includes("--google");
if (args.some((arg) => !["--reuse-web", "--google"].includes(arg)) || (google && args.includes("--reuse-web"))) {
  throw new Error("Use --reuse-web or --google for a freshly compiled Google QA build.");
}
const googleEnv = google ? {
  CHESSCITO_ANDROID_SUPABASE_PROJECT_REF: process.env.CHESSCITO_ANDROID_SUPABASE_PROJECT_REF,
  CHESSCITO_ANDROID_SUPABASE_URL: process.env.CHESSCITO_ANDROID_SUPABASE_URL,
  CHESSCITO_ANDROID_SUPABASE_PUBLISHABLE_KEY: process.env.CHESSCITO_ANDROID_SUPABASE_PUBLISHABLE_KEY,
  CHESSCITO_ANDROID_GOOGLE_OAUTH: "1",
  CHESSCITO_ANDROID_GOOGLE_RESTORE: process.env.CHESSCITO_ANDROID_GOOGLE_RESTORE ?? "0",
} : {};
if (google && !Object.values(googleEnv).every(Boolean)) {
  throw new Error("Google QA requires the public Learn project reference, URL and publishable key.");
}
const sourceCommit = spawnSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).stdout?.trim();

if (Number(process.versions.node.split(".")[0]) < 22) throw new Error("Android QA requires Node 22 or later.");

function localDirectory(value, fallback) {
  const directory = path.resolve(repo, value || fallback);
  if (!directory.startsWith(path.join(repo, ".cache") + path.sep)) {
    throw new Error("QA outputs and Gradle cache must be inside this repository's .cache directory.");
  }
  mkdirSync(directory, { recursive: true });
  return directory;
}
const output = localDirectory(process.env.CHESSCITO_QA_OUTPUT_DIR, ".cache/android-qa");
const cachedGradle = ".cache/chesscito-learn-android/native-build/gradle";
const gradleHome = localDirectory(process.env.CHESSCITO_QA_GRADLE_HOME,
  existsSync(path.join(repo, cachedGradle)) ? cachedGradle : ".cache/android-qa/gradle");
const androidHome = localDirectory(path.join(output, "android-user"));
const temporary = localDirectory(path.join(output, "tmp"));
const nativeBuild = localDirectory(path.join(output, "native-build"));
const projectCache = localDirectory(path.join(output, "gradle-project-cache"));
const sdk = process.env.ANDROID_SDK_ROOT || process.env.ANDROID_HOME || path.join(os.homedir(), "Library/Android/sdk");
const discoveredJava = !process.env.JAVA_HOME && process.platform === "darwin"
  ? spawnSync("/usr/libexec/java_home", ["-v", "21"], { encoding: "utf8" }) : undefined;
const javaHome = process.env.JAVA_HOME || discoveredJava?.stdout?.trim();
if (!javaHome || !existsSync(path.join(sdk, "platforms/android-36"))) {
  throw new Error("Provide JDK 21 through JAVA_HOME and an installed Android SDK 36.");
}
const keyStore = path.join(androidHome, "debug.keystore");
// Whitelist the child environment: do not inherit project/service credentials,
// release signing variables, dotenv settings or a disk-threshold override.
const env = {
  PATH: [path.dirname(process.execPath), path.join(javaHome, "bin"), "/opt/homebrew/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin"].join(path.delimiter),
  HOME: os.homedir(), JAVA_HOME: javaHome, ANDROID_HOME: sdk, ANDROID_SDK_ROOT: sdk,
  ANDROID_USER_HOME: androidHome, GRADLE_USER_HOME: gradleHome,
  TMPDIR: temporary, LANG: "en_US.UTF-8",
  CHESSCITO_QA_BUILD_ROOT: nativeBuild, CHESSCITO_ANDROID_QA_KEYSTORE: keyStore,
  NEXT_PUBLIC_BUILD_SHA: sourceCommit ?? "",
  ...googleEnv,
};
function run(command, parameters, cwd = app, capture = false) {
  const result = spawnSync(command, parameters, { cwd, env, encoding: "utf8", stdio: capture ? "pipe" : "inherit" });
  if (result.error || result.status !== 0) throw new Error(`QA tool failed: ${path.basename(command)} (exit ${result.status ?? "unavailable"}).`);
  return result.stdout || "";
}

run(process.execPath, ["--experimental-strip-types", "-e",
  `import(${JSON.stringify(pathToFileURL(path.join(app, "scripts/preflight-disk.ts")).href)}).then(m=>m.default())`], repo);
const javaVersion = spawnSync(path.join(javaHome, "bin/java"), ["-version"], { env, encoding: "utf8" });
if (!/version "21[.\"]/.test(javaVersion.stderr || "")) throw new Error("Use JDK 21 for the reviewed Android QA build.");

if (!args.includes("--reuse-web")) {
  run(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--config", "vite.android.config.ts"]);
}
if (!existsSync(path.join(app, "android-dist/index.html"))) throw new Error("Build Android Web assets first.");
run(process.execPath, ["node_modules/@capacitor/cli/bin/capacitor", "sync", "android"]);
if (!existsSync(keyStore)) {
  // These are Android's standard public debug credentials, never release keys.
  run(path.join(javaHome, "bin/keytool"), ["-genkeypair", "-keystore", keyStore,
    "-storepass", "android", "-alias", "androiddebugkey", "-keypass", "android",
    "-dname", "CN=Android Debug,O=Android,C=US", "-keyalg", "RSA", "-keysize", "2048", "-validity", "10000"]);
}
writeFileSync(path.join(app, "android/local.properties"), `sdk.dir=${sdk.replaceAll("\\", "\\\\")}\n`);
run("./gradlew", ["--offline", "--no-daemon", "--max-workers=2", "--project-cache-dir", projectCache,
  "--init-script", "qa-build.init.gradle", ":app:assembleDebug"], path.join(app, "android"));

const apk = path.join(nativeBuild, "_app/outputs/apk/debug/app-debug.apk");
const toolsVersion = readdirSync(path.join(sdk, "build-tools"))
  .filter((name) => /^\d+\.\d+\.\d+$/.test(name)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).at(-1);
if (!toolsVersion) throw new Error("Android build tools are missing.");
const tools = path.join(sdk, "build-tools", toolsVersion);
const badging = run(path.join(tools, "aapt"), ["dump", "badging", apk], app, true);
const packageInfo = /package: name='([^']+)' versionCode='([^']+)' versionName='([^']+)'/.exec(badging);
if (!packageInfo || packageInfo[1] !== "com.chesscito.learn.qa214" || packageInfo[2] !== "6" || packageInfo[3] !== "1.0.5-qa") {
  throw new Error("Unexpected QA application ID or version; no installation was performed.");
}
const certificate = run(path.join(tools, "apksigner"), ["verify", "--print-certs", apk], app, true);
const manifest = {
  apk, sha256: createHash("sha256").update(readFileSync(apk)).digest("hex"),
  packageId: packageInfo[1], versionCode: Number(packageInfo[2]), versionName: packageInfo[3],
  signerSha256: /Signer #1 certificate SHA-256 digest: ([a-f0-9]+)/i.exec(certificate)?.[1] || null,
  variant: "debug", google, sourceCommit, installed: false,
};
if (!manifest.signerSha256) throw new Error("QA certificate could not be verified.");
writeFileSync(path.join(output, "apk-qa-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(JSON.stringify(manifest, null, 2));
