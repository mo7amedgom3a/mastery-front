#!/usr/bin/env node
/**
 * `npm run dev`: the Next dev server, plus the local labs sandbox Worker on port 8799.
 *
 * Labs with custom UI (`surface`, `custom_widget` blocks) run their code on the sandbox host. In
 * development that host is `http://localhost:8799`; without it those blocks show "تعذر تشغيل هذه
 * الواجهة". The sandbox is not started when it already runs, or when
 * NEXT_PUBLIC_LABS_SANDBOX_ORIGIN points somewhere else. `npm run dev:next` is Next alone.
 */
import { spawn } from "node:child_process";
import { mkdirSync, openSync } from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import path from "node:path";

const require = createRequire(import.meta.url);
const root = process.cwd();
const SANDBOX_PORT = 8799;
const SANDBOX_ORIGIN = `http://localhost:${SANDBOX_PORT}`;
const windows = process.platform === "win32";

/** The environment Next gets: read before the .env files are loaded here, so Next loads them itself. */
const nextEnv = { ...process.env };

function configuredOrigin() {
  try {
    require("@next/env").loadEnvConfig(root, true, { info() {}, error() {} });
  } catch {
    // No env loader: the shell's environment is all there is.
  }
  return (process.env.NEXT_PUBLIC_LABS_SANDBOX_ORIGIN ?? "").trim().replace(/\/$/, "");
}

function listening(host) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port: SANDBOX_PORT });
    const done = (answer) => {
      socket.destroy();
      resolve(answer);
    };
    socket.setTimeout(600, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });
}

let sandbox = null;

function stopSandbox() {
  if (!sandbox || sandbox.exitCode !== null) return;
  try {
    // The Worker runs under npm: end the whole group, not only npm.
    if (windows) spawn("taskkill", ["/pid", String(sandbox.pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(-sandbox.pid, "SIGTERM");
  } catch {
    sandbox.kill();
  }
  sandbox = null;
}

async function startSandbox() {
  const origin = configuredOrigin();
  if (origin && origin !== SANDBOX_ORIGIN && origin !== `http://127.0.0.1:${SANDBOX_PORT}`) return;
  if ((await listening("127.0.0.1")) || (await listening("::1"))) {
    console.log(`  labs sandbox: already running on ${SANDBOX_ORIGIN}`);
    return;
  }
  const folder = path.join(root, "node_modules", ".cache", "labs-sandbox");
  mkdirSync(folder, { recursive: true });
  const logFile = path.join(folder, "dev.log");
  const log = openSync(logFile, "w");
  sandbox = spawn(windows ? "npm.cmd" : "npm", ["run", "labs:sandbox"], {
    cwd: root,
    stdio: ["ignore", log, log],
    detached: !windows,
    shell: windows,
  });
  console.log(`  labs sandbox: ${SANDBOX_ORIGIN} (log: ${path.relative(root, logFile)})`);
  sandbox.once("exit", (code) => {
    if (code) console.warn(`\n  labs sandbox stopped (code ${code}). Custom lab UI will show its fallback text. See ${path.relative(root, logFile)}\n`);
  });
  sandbox.once("error", (error) => console.warn(`  labs sandbox did not start: ${error.message}`));
}

await startSandbox();

const next = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "dev", ...process.argv.slice(2)], {
  cwd: root,
  stdio: "inherit",
  env: nextEnv,
});

// Ctrl+C reaches Next by itself (same terminal group); other signals are passed on.
process.on("SIGINT", () => {});
process.on("SIGTERM", () => next.kill("SIGTERM"));
process.on("SIGHUP", () => next.kill("SIGHUP"));
process.on("exit", stopSandbox);

next.once("exit", (code, signal) => {
  stopSandbox();
  process.exit(code ?? (signal ? 1 : 0));
});
