// Local-only viewer server: serves the page, streams the event log over SSE, and keeps the building the user set up.
import http from "node:http";
import { readFileSync, statSync, openSync, readSync, closeSync, writeFileSync, renameSync, rmSync, mkdirSync, chmodSync } from "node:fs";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { cleanConfig, generate, validate } from "../web/world/building.js";
import { extname, join, normalize, resolve, sep } from "node:path";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json" };
const LOCAL = /^(localhost|127\.0\.0\.1)(:\d+)?$/;

// only lines that are one JSON object with a time; anything else in the log is ignored
const jsonLines = text => text.split("\n").filter(l => { try { const v = JSON.parse(l); return v !== null && typeof v === "object" && Number.isFinite(v.ts); } catch { return false; } });

export function start({ port = 4747, dir, webDir, idleMs = 30 * 60 * 1000, replayMs = 15 * 60 * 1000 }) {
  const file = join(dir, "events.jsonl"), old = join(dir, "events.1.jsonl");
  const clients = new Set();
  let offset = 0, ino = 0, rest = "", lastClient = Date.now();
  try { const s = statSync(file); offset = s.size; ino = s.ino; } catch {}

  // read what was appended since the last poll; a shrunk or replaced file is read from the start
  function poll() {
    let s;
    try { s = statSync(file); } catch { return; }
    if (s.ino !== ino || s.size < offset) { offset = 0; rest = ""; ino = s.ino; }
    if (s.size === offset) return;
    const buf = Buffer.alloc(s.size - offset), fd = openSync(file, "r");
    try { readSync(fd, buf, 0, buf.length, offset); } finally { closeSync(fd); }
    offset = s.size;
    const text = rest + buf.toString("utf8"), cut = text.lastIndexOf("\n");
    rest = text.slice(cut + 1); // a line still being written waits for its newline
    for (const l of jsonLines(text.slice(0, cut + 1))) for (const c of clients) c.write(`data: ${l}\n\n`);
  }

  function replay(res) {
    const since = Date.now() - replayMs;
    for (const f of [old, file]) {
      let text = "";
      try { text = readFileSync(f, "utf8"); } catch { continue; }
      for (const l of jsonLines(text.slice(0, text.lastIndexOf("\n") + 1))) if (JSON.parse(l).ts >= since) res.write(`data: ${l}\n\n`);
    }
  }

  const server = http.createServer((req, res) => {
    // a page on another site must not be able to read this through DNS tricks
    if (!LOCAL.test(req.headers.host ?? "")) { res.writeHead(403).end("forbidden"); return; }
    let path;
    try { path = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { res.writeHead(400).end(); return; }
    if (path.startsWith("/api/")) return api(req, res, path);
    if (req.method !== "GET") { res.writeHead(405).end(); return; }
    if (path === "/health") { res.writeHead(200, { "content-type": TYPES[".json"] }).end('{"agentarium":true}'); return; }
    if (path === "/events") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive", "cross-origin-resource-policy": "same-origin" });
      res.write("retry: 2000\n\n");
      poll(); replay(res);
      clients.add(res);
      res.on("close", () => { clients.delete(res); lastClient = Date.now(); });
      return;
    }
    const root = resolve(webDir), target = resolve(join(root, normalize(path === "/" ? "/index.html" : path)));
    if (target !== root && !target.startsWith(root + sep)) { res.writeHead(403).end("forbidden"); return; }
    try {
      const body = readFileSync(target);
      res.writeHead(200, { "content-type": TYPES[extname(target)] ?? "application/octet-stream", "cache-control": "no-store", "x-content-type-options": "nosniff", "cross-origin-resource-policy": "same-origin" }).end(body);
    } catch { res.writeHead(404).end("not found"); }
  });

  // ---- the settings API (ADR 0005). Writes only from this page: browsers always send Origin on a cross-site write,
  // and a JSON body makes them ask first (a preflight this server never answers), so another site cannot write here.
  const building = join(dir, "building.json");
  // per-launch write token (ADR 0005); bin/agentarium prints it in the page address, the page keeps it in memory
  const token = randomBytes(18).toString("base64url");
  // modes on create only apply to new files: tighten ones left behind with looser modes
  mkdirSync(dir, { recursive: true, mode: 0o700 }); chmodSync(dir, 0o700);
  writeFileSync(join(dir, "token"), token, { mode: 0o600 }); chmodSync(join(dir, "token"), 0o600);
  const tokenOk = t => { const a = Buffer.from(String(t ?? "")), b = Buffer.from(token); return a.length === b.length && timingSafeEqual(a, b); }; // bytes, not characters
  const failed = (res, e) => json(res, 500, { error: `could not save: ${e.code ?? "error"}` });
  const json = (res, status, body) => res.writeHead(status, { "content-type": TYPES[".json"], "cache-control": "no-store", "cross-origin-resource-policy": "same-origin" }).end(JSON.stringify(body));
  function api(req, res, path) {
    if (path !== "/api/building") return json(res, 404, { error: "not found" });
    if (req.method === "GET") {
      try { return json(res, 200, JSON.parse(readFileSync(building, "utf8"))); } catch { return json(res, 404, { error: "no saved building" }); }
    }
    const port = server.address().port, origin = req.headers.origin;
    if (origin !== `http://127.0.0.1:${port}` && origin !== `http://localhost:${port}`) return json(res, 403, { error: "only this page may change settings" });
    if (!tokenOk(req.headers["x-agentarium-token"])) return json(res, 403, { error: "open the address agentarium printed (it carries the key for saving)" });
    if (req.method === "DELETE") { try { rmSync(building, { force: true }); } catch (e) { return failed(res, e); } return json(res, 200, { ok: true }); }
    if (req.method !== "PUT") return json(res, 405, { error: "use GET, PUT or DELETE" });
    if (!/^application\/json\b/.test(req.headers["content-type"] ?? "")) return json(res, 415, { error: "send JSON" });
    const chunks = []; let size = 0;
    req.on("error", () => {});
    req.on("data", d => { size += d.length; if (size > 256 * 1024) { json(res, 413, { error: "too big" }); req.destroy(); } else chunks.push(d); });
    req.on("end", () => {
      if (res.headersSent) return;
      let raw;
      try { raw = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return json(res, 400, { error: "not JSON" }); }
      try {
        const { config, errors } = cleanConfig(raw);
        if (errors) return json(res, 422, { errors });
        const problems = validate(generate(config));
        if (problems.length) return json(res, 422, { errors: problems });
        // written whole or not at all, readable by this user only
        writeFileSync(building + ".tmp", JSON.stringify(config, null, 2), { mode: 0o600 }); chmodSync(building + ".tmp", 0o600);
        renameSync(building + ".tmp", building);
        json(res, 200, { ok: true, config });
      } catch (e) { failed(res, e); }
    });
  }

  const tail = setInterval(poll, 500);
  const idle = setInterval(() => {
    if (!clients.size && Date.now() - lastClient > idleMs) server.close();
  }, Math.min(idleMs, 60 * 1000));
  server.on("close", () => { clearInterval(tail); clearInterval(idle); });

  return new Promise((ok, fail) => {
    server.once("error", fail);
    server.listen(port, "127.0.0.1", () => ok(server));
  });
}
