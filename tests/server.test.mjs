import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { once } from "node:events";
import { mkdtempSync, writeFileSync, appendFileSync, renameSync, mkdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { start } from "../server/server.mjs";

const sleep = ms => new Promise(r => setTimeout(r, ms));
function setup(opts = {}) {
  const dir = mkdtempSync(join(tmpdir(), "agt-srv-")), webDir = join(dir, "web");
  mkdirSync(webDir); writeFileSync(join(webDir, "index.html"), "<p>hi</p>"); writeFileSync(join(dir, "secret.txt"), "TOP");
  return start({ port: 0, dir, webDir, ...opts }).then(server => ({ server, dir, port: server.address().port }));
}
function get(port, path, headers = {}, method = "GET", data) {
  return new Promise((res, rej) => {
    const req = http.request({ host: "127.0.0.1", port, path, headers, method }, r => {
      let body = ""; r.on("data", d => (body += d)); r.on("end", () => res({ status: r.statusCode, body, type: r.headers["content-type"] }));
    });
    req.on("error", rej); req.end(data);
  });
}
// collects SSE data lines until closed
function listen(port) {
  const got = [];
  const req = http.get({ host: "127.0.0.1", port, path: "/events" }, r => {
    r.setEncoding("utf8");
    r.on("data", d => { for (const l of d.split("\n")) if (l.startsWith("data: ")) got.push(JSON.parse(l.slice(6))); });
  });
  return { got, close: () => req.destroy() };
}
const line = o => JSON.stringify({ session: "s", event: "Stop", ...o }) + "\n";

test("local only: address, host check, no path escape", async () => {
  const { server, port } = await setup();
  assert.equal(server.address().address, "127.0.0.1");
  assert.equal((await get(port, "/", { Host: "evil.example" })).status, 403);
  const ok = await get(port, "/", { Host: `localhost:${port}` });
  assert.deepEqual([ok.status, ok.body], [200, "<p>hi</p>"]);
  assert.match(ok.type, /text\/html/);
  for (const p of ["/../secret.txt", "/%2e%2e/secret.txt", "/..%2fsecret.txt", "/web/../../secret.txt"]) {
    const r = await get(port, p);
    assert.ok(r.status === 403 || r.status === 404, p);
    assert.ok(!r.body.includes("TOP"));
  }
  assert.deepEqual(JSON.parse((await get(port, "/health")).body), { agentarium: true });
  server.close(); server.closeAllConnections();
});

test("replays recent lines, skips junk, tails new ones, survives rotation", async () => {
  const { server, dir, port } = await setup();
  const now = Date.now(), file = join(dir, "events.jsonl");
  writeFileSync(file, line({ ts: now - 20 * 60000, n: "old" }) + line({ ts: now - 60000, n: "recent" }) + '{"half":\ngarbage\n');
  const c = listen(port);
  await sleep(400);
  assert.deepEqual(c.got.map(g => g.n), ["recent"]);
  appendFileSync(file, line({ ts: Date.now(), n: "new" }));
  await sleep(1500);
  assert.deepEqual(c.got.map(g => g.n), ["recent", "new"]);
  renameSync(file, join(dir, "events.1.jsonl"));
  writeFileSync(file, line({ ts: Date.now(), n: "after-rotation" }));
  await sleep(1500);
  assert.deepEqual(c.got.map(g => g.n), ["recent", "new", "after-rotation"]);
  c.close(); server.close(); server.closeAllConnections();
});

test("exits by itself when nobody watches", async () => {
  const { server } = await setup({ idleMs: 300 });
  await Promise.race([once(server, "close"), sleep(3000).then(() => { throw new Error("still running"); })]);
});

test("a null or odd JSON line cannot take the viewer down", async () => {
  const { server, dir, port } = await setup();
  writeFileSync(join(dir, "events.jsonl"), "null\n[1]\n7\n" + line({ ts: Date.now(), n: "ok" }));
  const c = listen(port);
  await sleep(400);
  assert.deepEqual(c.got.map(g => g.n), ["ok"]);
  assert.equal((await get(port, "/health")).status, 200);
  c.close(); server.close(); server.closeAllConnections();
});

test("the building is saved only by this page, checked first, and kept for the next start", async () => {
  const { server, dir, port } = await setup();
  const tok = readFileSync(join(dir, "token"), "utf8"), me = { origin: `http://127.0.0.1:${port}`, "content-type": "application/json", "x-agentarium-token": tok };
  assert.equal(statSync(join(dir, "token")).mode & 0o777, 0o600);
  const good = JSON.stringify({ name: "Agent Town HQ", floors: [{ level: -1, template: "infrastructure" }, { level: 1, template: "collaboration", name: "Main Office" }, { level: 2, template: "engineering" }] });
  assert.equal((await get(port, "/api/building")).status, 404);
  // another site, no origin, another port, form posts: refused, nothing written
  for (const h of [{ ...me, origin: "https://evil.example" }, { "content-type": "application/json", "x-agentarium-token": tok }, { ...me, origin: `http://127.0.0.1:${port + 1}` }, { ...me, "x-agentarium-token": "wrong" }, { origin: me.origin, "content-type": "application/json" }]) assert.equal((await get(port, "/api/building", h, "PUT", good)).status, 403);
  assert.equal((await get(port, "/api/building", { ...me, "content-type": "text/plain" }, "PUT", good)).status, 415);
  assert.equal((await get(port, "/api/building", { ...me, origin: "https://evil.example" }, "DELETE")).status, 403);
  assert.equal(existsSync(join(dir, "building.json")), false);
  // broken buildings are refused with reasons
  const bad = await get(port, "/api/building", me, "PUT", JSON.stringify({ floors: [{ level: 1 }, { level: 1 }] }));
  assert.equal(bad.status, 422); assert.match(JSON.parse(bad.body).errors.join(), /two floors on level 1/);
  assert.equal((await get(port, "/api/building", me, "PUT", "{nope")).status, 400);
  // a good one is saved, private, and served back
  const ok = await get(port, "/api/building", me, "PUT", good);
  assert.equal(ok.status, 200, ok.body);
  assert.equal(statSync(join(dir, "building.json")).mode & 0o777, 0o600);
  assert.equal(JSON.parse((await get(port, "/api/building")).body).name, "Agent Town HQ");
  server.close(); server.closeAllConnections();
  const again = await start({ port: 0, dir, webDir: join(dir, "web") });
  assert.equal(JSON.parse((await get(again.address().port, "/api/building")).body).floors.length, 3, "kept across a restart");
  const p2 = again.address().port, del = { origin: `http://localhost:${p2}` };
  assert.equal((await get(p2, "/api/building", { ...del, "x-agentarium-token": tok }, "DELETE")).status, 403, "a token from the last launch no longer works");
  assert.equal((await get(p2, "/api/building", { ...del, "x-agentarium-token": readFileSync(join(dir, "token"), "utf8") }, "DELETE")).status, 200);
  assert.equal((await get(again.address().port, "/api/building")).status, 404);
  again.close(); again.closeAllConnections();
  assert.equal(readFileSync(join(dir, "secret.txt"), "utf8"), "TOP");
});
