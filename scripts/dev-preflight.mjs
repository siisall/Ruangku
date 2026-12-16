#!/usr/bin/env node
/* global process, console */
// Dijalankan sebelum `pnpm dev`. Memastikan port yang dibutuhkan ketiga app kosong,
// dan menyebutkan proses yang sedang memakainya — biasanya `pnpm dev` sebelumnya
// yang masih berjalan di terminal lain. Tanpa ini, app kedua langsung mati saat
// start-up dan Turborepo ikut mematikan app lainnya.
//
//   web  (apps/web)  → 3000
//   api  (apps/api)  → API_PORT, default 8000
//   docs (apps/docs) → 3002
//
// Set SKIP_PORT_CHECK=1 untuk melewati pengecekan ini.

import { execFileSync } from "node:child_process";
import net from "node:net";

if (process.env.SKIP_PORT_CHECK === "1") process.exit(0);

const PORTS = [
  { port: 3000, app: "web (apps/web)" },
  { port: Number(process.env.API_PORT) || 8000, app: "api (apps/api)" },
  { port: 3002, app: "docs (apps/docs)" },
];

/** Bernilai true jika ada proses yang menerima koneksi di port tersebut (loopback IPv4 atau IPv6). */
function inUse(port) {
  const probe = (host) =>
    new Promise((resolve) => {
      const socket = net.connect({ port, host });
      socket.setTimeout(600);
      socket.once("connect", () => {
        socket.destroy();
        resolve(true);
      });
      socket.once("timeout", () => {
        socket.destroy();
        resolve(false);
      });
      socket.once("error", () => resolve(false));
    });
  return Promise.all([probe("127.0.0.1"), probe("::1")]).then((r) => r.some(Boolean));
}

/** "node (pid 123): next-server …" melalui lsof, jika tersedia. */
function holder(port) {
  try {
    const pids = execFileSync("lsof", ["-t", `-iTCP:${port}`, "-sTCP:LISTEN"], { encoding: "utf8" })
      .trim()
      .split("\n")
      .filter(Boolean);
    return pids.map((pid) => {
      let cmd = "";
      try {
        cmd = execFileSync("ps", ["-o", "command=", "-p", pid], { encoding: "utf8" }).trim();
      } catch {
        /* proses sudah berhenti */
      }
      return { pid, cmd: cmd.length > 110 ? `${cmd.slice(0, 107)}…` : cmd };
    });
  } catch {
    return [];
  }
}

const busy = [];
for (const entry of PORTS) {
  if (await inUse(entry.port)) busy.push({ ...entry, procs: holder(entry.port) });
}

if (busy.length > 0) {
  const lines = [
    "",
    "  pnpm dev can't start — these ports are already in use:",
    "",
    ...busy.flatMap(({ port, app, procs }) => [
      `    ${port}  needed by ${app}`,
      ...(procs.length
        ? procs.map((p) => `        held by pid ${p.pid}${p.cmd ? `: ${p.cmd}` : ""}`)
        : ["        (could not tell which process — try: lsof -nP -iTCP:" + port + " -sTCP:LISTEN)"]),
    ]),
    "",
    "  Usually an earlier `pnpm dev` is still running in another terminal — stop it",
    "  with Ctrl+C there, or end the process above (kill <pid>), then run pnpm dev again.",
    "  To start a single app instead: pnpm --filter @ruangku/web dev (or @ruangku/api, @ruangku/docs).",
    "",
  ];
  console.error(lines.join("\n"));
  process.exit(1);
}