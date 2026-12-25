import { test } from "node:test";
import assert from "node:assert/strict";
import { fetched, mine, rows } from "../src/usage.js";

const req = (q = "") => new Request("https://x.test/mcp" + q, { headers: { "user-agent": "claude-code/2.1 (cli)" } });
const NOW = Date.parse("2026-12-22T19:37:02Z");
const call = { method: "tools/call", params: { name: "get" } };

test("a call counts once, and once per missing thing", () => {
  const res = { result: { structuredContent: { missing: ["Dragon Roar", { asked: "sofa" }] } } };
  assert.deepEqual(rows(req(), "s", call, res, NOW), [
    ["2026-12-22", "s", 0, "claude-code", "call:get"],
    ["2026-12-22", "s", 0, "claude-code", "slot:19:30"],
    ["2026-12-22", "s", 0, "claude-code", "missing:dragon roar"],
    ["2026-12-22", "s", 0, "claude-code", "missing:sofa"],
  ]);
});
test("our own tests are kept apart, errors and connections are named", () => {
  assert.deepEqual(rows(req("?us=1"), "s", call, { result: { isError: true } }, NOW), [["2026-12-22", "s", 1, "claude-code", "error"]]);
  assert.deepEqual(rows(req(), "s", { method: "initialize", params: { clientInfo: { name: "Cursor" } } }, { result: {} }, NOW), [["2026-12-22", "s", 0, "cursor", "connect"]]);
  assert.deepEqual(rows(req(), "s", { method: "tools/list" }, { result: {} }, NOW), []);
});

test("an answer that names something paid is counted", () => {
  const said = (text) => rows(req(), "s", call, { result: { content: [{ type: "text", text }] } }, NOW).map((r) => r[4]);
  assert.ok(said('{"limit_note":"$19 once: https://x.test/?us=1&from=mcp#pack"}').includes("offer"));
  assert.ok(!said("{}").includes("offer"));
});
test("a directory user is named by app", () => {
  const r = new Request("https://x.test/mcp", { headers: { "user-agent": "Claude-User", "x-anthropic-client": "Cowork" } });
  assert.equal(rows(r, "s", call, { result: {} }, NOW)[0][3], "claude-user:cowork");
});
test("a fetched file counts unless our own page asked for it", () => {
  const saved = [], env = { USAGE: { prepare: () => ({ bind: (...r) => r }), batch: async (all) => saved.push(...all) } }, ctx = { waitUntil() {} };
  const get = (headers) => fetched(env, ctx, new Request("https://x.test/sounds/a.mp3", { headers }), "s", new Response("x"), NOW);
  get({ "user-agent": "curl/8" }); get({ "user-agent": "Mozilla/5.0", referer: "https://anvolworks.com/games/" });
  assert.deepEqual(saved, [["2026-12-22", "s", 0, "curl", "file"]]);
});
test("our own address counts as us, and nobody else's does", () => {
  const env = { OUR_ADDRESS: "192.0.2.7 2001:db8:1:2:aaaa::1" }, from = (ip, e = env) => mine(new Request("https://x.test/", { headers: ip ? { "cf-connecting-ip": ip } : {} }), e);
  assert.deepEqual(["192.0.2.7", "2001:db8:1:2::9", "2001:db8:1:2:3:4:5:6"].map((ip) => from(ip)), [1, 1, 1]);
  assert.deepEqual(["192.0.2.70", "2001:db8:1:3::9", "2001:db8::1:2:0:9", ""].map((ip) => from(ip)), [0, 0, 0, 0]);
  assert.equal(from("192.0.2.7", {}), 0);
});
