#!/usr/bin/env node
/** Reproducible UI evidence without loading the worktree's environment files. */
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const net = require("node:net");
const { spawn } = require("node:child_process");

const app = path.resolve(__dirname, "..");
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "chesscito-cosmetic-ui-"));
const config = path.join(app, ".tmp", `cosmetic-ui-${process.pid}.config.ts`);
let server;
async function freePort() {
  const socket = net.createServer();
  await new Promise((resolve, reject) => { socket.once("error", reject); socket.listen(0, "127.0.0.1", resolve); });
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}
async function main() {
  for (const name of ["public", "content", "scripts", "node_modules"]) {
    if (fs.existsSync(path.join(app, name))) fs.symlinkSync(path.join(app, name), path.join(temporary, name), "dir");
  }
  fs.cpSync(path.join(app, "src"), path.join(temporary, "src"), { recursive: true });
  for (const name of ["package.json", "next.config.js", "tsconfig.json", "next-env.d.ts", "postcss.config.js", "tailwind.config.js"]) {
    fs.copyFileSync(path.join(app, name), path.join(temporary, name));
  }
  const tsconfig = JSON.parse(fs.readFileSync(path.join(temporary, "tsconfig.json"), "utf8"));
  tsconfig.extends = path.resolve(app, "../../tsconfig.json");
  fs.writeFileSync(path.join(temporary, "tsconfig.json"), JSON.stringify(tsconfig));
  const port = await freePort();
  const baseURL = `http://127.0.0.1:${port}`;
  const env = Object.fromEntries(["PATH", "HOME", "TMPDIR", "SystemRoot"].filter((name) => process.env[name]).map((name) => [name, process.env[name]]));
  Object.assign(env, { NEXT_TELEMETRY_DISABLED: "1", NEXT_PUBLIC_CHESSCITO_MODE: "full",
    NEXT_PUBLIC_CHAIN_ID: "42220", NEXT_PUBLIC_COSMETIC_SHOP_ENABLED: "true",
    NEXT_PUBLIC_COSMETIC_LOCAL_PREVIEW: "true", NEXT_PUBLIC_APP_URL: baseURL,
    NEXT_PUBLIC_PREVIEW_URL: baseURL, CONTENT_CACHE_DISABLED: "1", BASE_URL: baseURL });
  server = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "dev", "--port", String(port), "--hostname", "127.0.0.1"], { cwd: temporary, env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  const collect = (chunk) => { output = (output + chunk.toString()).slice(-12000); };
  server.stdout.on("data", collect); server.stderr.on("data", collect);
  const deadline = Date.now() + 90000;
  let ready = false;
  while (Date.now() < deadline && server.exitCode === null) {
    try { if ((await fetch(`${baseURL}/dev/cosmetic-shop`)).ok) { ready = true; break; } } catch {}
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  if (!ready) throw new Error(`Local fixture did not start.\n${output}`);
  fs.mkdirSync(path.dirname(config), { recursive: true });
  fs.writeFileSync(config, `import { defineConfig } from "@playwright/test";
import base from "../playwright.config";
import path from "node:path";
export default defineConfig({ ...base, testDir: path.resolve(__dirname,"../e2e"),
  globalSetup: path.resolve(__dirname,"../scripts/preflight-disk.ts"), webServer: undefined,
  outputDir: path.resolve(__dirname,"../e2e-results/cosmetics"), reporter: [["list"]],
  use: { ...base.use, baseURL: process.env.BASE_URL } });
`);
  const test = spawn(process.execPath, [require.resolve("@playwright/test/cli"), "test", "--config", config, "cosmetic-shop.spec.ts", "--project=minipay", "--workers=1"], { cwd: app, env, stdio: "inherit" });
  const code = await new Promise((resolve, reject) => { test.once("error", reject); test.once("exit", resolve); });
  process.exitCode = code ?? 1;
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(async () => {
  if (server && server.exitCode === null) {
    server.kill("SIGTERM");
    await new Promise((resolve) => { server.once("exit", resolve); setTimeout(resolve, 3000).unref(); });
  }
  fs.rmSync(config, { force: true });
  fs.rmSync(temporary, { recursive: true, force: true });
});
