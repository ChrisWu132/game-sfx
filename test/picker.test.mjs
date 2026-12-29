import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({ resolve: (s, c, n) => s.endsWith(".json") ? { ...n(s, { ...c, importAttributes: { type: "json" } }), importAttributes: { type: "json" } } : n(s, c) });
const { default: app, getGameSounds } = await import("../src/worker.js"), { codeFor, link } = await import("../src/full.js");
const K = "test-key", env = { FULL_KEY: K, OUR_ADDRESS: "9.9.9.9" }, ctx = { waitUntil() {} };
const post = async (body, ip = "1.1.1.1") => { const r = await app.fetch(new Request("https://anvolworks.com/games/picker", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { "cf-connecting-ip": ip } }), env, ctx); return { status: r.status, cors: r.headers.get("access-control-allow-origin"), body: r.status === 204 ? null : await r.json() }; };
const SET = "style=realistic&want=footstep on grass,frog,tape peel,snake hiss,body fall,rat scurrying,whisper";

test("the Sounds button gets free takes and rough copies, clean files only with a code", async () => {
  const { body, cors } = await post({ set: SET }); assert.equal(cors, "*");
  const step = body.sounds[0]; assert.equal(step.file, "footstep_grass.mp3"); assert.ok(step.takes.length > 2); assert.match(step.real[0].listen, /\/games\/full\/p\/\d+\.mp3$/);
  for (const s of body.sounds) for (const t of s.real || []) { assert.equal(t.url, undefined); assert.ok(!JSON.stringify(body).includes(link(K, "https://anvolworks.com/games", t.id))); }
  assert.ok(body.sounds.some((s) => !s.takes.length && s.real), "a locked sound is listed");
  const paid = (await post({ set: SET, unlock: codeFor(K, "cs_live_x") })).body; assert.ok(paid.open); assert.equal(paid.sounds[0].real[0].url, link(K, "https://anvolworks.com/games", paid.sounds[0].real[0].id));
  const bad = (await post({ set: SET, unlock: "GS-0000000000000000-0000000000000000" })).body; assert.ok(bad.wrong_code && !bad.open && !bad.sounds[0].real[0].url);
});
test("the payment link says who clicked", async () => {
  assert.match((await post({ set: SET })).body.buy, /=games-picker-web$/); assert.match((await post({ set: SET }, "9.9.9.9")).body.buy, /=games-picker-us$/);
});
test("nonsense is refused, known steps are counted", async () => {
  for (const b of ["", "nope", "null", "[]", { set: 5 }, { set: "style=retro" }, { step: "drop table" }]) assert.equal((await post(b)).status, 400, JSON.stringify(b));
  assert.equal((await post({ step: "pay" })).status, 204);
});
test("the answer offers the button, but not on the address for ChatGPT", () => {
  const b = getGameSounds({ events: ["jump", "a, \"b\" coin"], style: "retro" }, "https://anvolworks.com/games", K).sounds_button_in_a_web_game;
  assert.match(b.step_2, /data-set="style=retro&want=jump,[^"]*"><\/script>$/); assert.match(b.what, /paid full library/); assert.match(b.what, /localhost/);
  assert.equal(getGameSounds({ events: ["jump"] }, "https://games.anvolworks.com", K).sounds_button_in_a_web_game, undefined);
});
