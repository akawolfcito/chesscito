/**
 * Opens the theme builder on a fixed port, on this computer only.
 *
 * Running it twice is the usual slip, so an already open builder is reported
 * with its address instead of Next's EADDRINUSE stack trace.
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HOST = "127.0.0.1";
const PORT = Number(process.env.THEME_BUILDER_PORT ?? 3200);
const url = `http://localhost:${PORT}`;
const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const portIsBusy = () =>
  new Promise((resolve) => {
    const socket = net.connect(PORT, HOST);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });

async function builderAnswers() {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    return (await response.text()).includes("Chesscito Theme Builder");
  } catch {
    return false;
  }
}

if (await portIsBusy()) {
  if (await builderAnswers()) {
    console.log(`\n  Theme builder is already open: ${url}\n`);
    process.exit(0);
  }
  console.error(
    `\n  Port ${PORT} is taken by another program. Try:\n` +
      `  THEME_BUILDER_PORT=${PORT + 1} pnpm theme-builder\n`,
  );
  process.exit(1);
}

console.log(`\n  Theme builder: ${url}\n  Stop it with Ctrl + C\n`);
const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const child = spawn(
  process.execPath,
  [next, "dev", "--hostname", HOST, "--port", String(PORT)],
  { cwd: appDir, stdio: "inherit" },
);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
