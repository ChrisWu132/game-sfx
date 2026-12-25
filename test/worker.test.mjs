import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
// Workers import JSON without attributes; Node needs them.
registerHooks({ resolve: (s, c, n) => n(s, s.endsWith(".json") ? { ...c, importAttributes: { type: "json" } } : c) });
const { handle, matchEvent, getGameSounds, searchSounds } = await import("../src/worker.js").catch(async () => {
  const src = readFileSync(new URL("../src/worker.js", import.meta.url), "utf8")
    .replace('"./usage.js"', JSON.stringify(new URL("../src/usage.js", import.meta.url).href))
    .replace('import index from "../public/index.json";', `const index=${readFileSync(new URL("../public/index.json", import.meta.url), "utf8")};`)
    .replace('import { events, styles } from "../events.json";', `const {events,styles}=${readFileSync(new URL("../events.json", import.meta.url), "utf8")};`);
  return import("data:text/javascript," + encodeURIComponent(src));
});
const { events, styles } = JSON.parse(readFileSync(new URL("../events.json", import.meta.url), "utf8"));
const O = "https://x.test";

test("plain words land on the right event", () => {
  for (const [q, e] of [["game over", "game_over"], ["player jumps", "jump"], ["collect a coin", "coin"], ["level complete", "win"], ["enemy hit", "hit"], ["button click", "click"], ["金币", "coin"], ["跳跃", "jump"], ["通关", "win"], ["footsteps", "footstep"], ["glass breaking", "break"], ["laser gun", "shoot"], ["player dies", "game_over"], ["level up", "powerup"]])
    assert.equal(matchEvent(q), e, q);
  assert.equal(matchEvent("goal net"), null);
});
test("search finds the sound that is meant, not one that shares a word", () => {
  for (const [q, id] of [["ding", "opengameart/ding"], ["game over", "digital-audio/lowDown"], ["wood hammer", "opengameart/hammer"], ["wood impact", "impact-sounds/impactWood"], ["heavy impact", "opengameart/ground_slam"], ["kick", "digital-audio/zap"], ["spring", "opengameart/spring"], ["chair drag", undefined]])
    assert.equal(searchSounds({ query: q }, O).results[0]?.name.startsWith(id), id && true, q);
});
test("every event in every style returns files that exist", () => {
  for (const style of Object.keys(styles)) {
    const r = getGameSounds({ events: Object.keys(events), style }, O);
    assert.equal(r.missing.length, 0);
    for (const s of r.sounds) for (const u of [s.url, ...(s.alternates || [])]) assert.ok(existsSync(new URL("../public" + u.slice(O.length), import.meta.url)), u);
  }
});
test("missing sounds are reported, not faked", () => {
  const r = getGameSounds({ events: ["jump", "goal net"], style: "retro" }, O);
  assert.deepEqual(r.missing, ["goal net"]);
  assert.equal(r.sounds.length, 1);
});
test("protocol", () => {
  const call = (name, args) => handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, O);
  assert.equal(handle({ jsonrpc: "2.0", method: "notifications/initialized" }, O), null);
  assert.equal(handle({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, O).result.protocolVersion, "2025-06-18");
  assert.equal(handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }, O).result.tools.length, 2);
  assert.ok(call("get_game_sounds", { events: "jump" }).result.isError);
  assert.ok(call("get_game_sounds", { events: ["jump"], style: "x" }).result.isError);
  assert.ok(call("nope", {}).error);
  assert.ok(call("search_sounds", { query: "footstep snow" }).result.structuredContent.results[0].name.includes("footstep_snow"));
});

test("sounds people asked for and did not get", () => {
  for (const [q, e] of [["water splash", "splash"], ["chop vegetables", "chop_food"], ["wood chopping: axe on wood", "wood_chop"], ["cash register", "cash"], ["bus horn", "car_horn"], ["car crash", "car_crash"], ["metal latch", "unlock"], ["town hall tap: grand bell", "bell"], ["dragon roar", "roar"], ["bolt action rifle", "gunshot"], ["laser gun", "shoot"], ["perfect chime", "chime"], ["duck quack", "duck"], ["rooster crow", "rooster"], ["wolf howl", "wolf_howl"], ["fanfare", "trumpet"], ["tire screech", "tire_screech"], ["car skid", "car_skid"], ["shell casing", "casing"], ["horror sting", "sting"], ["refrigerator hum", "fridge_hum"], ["match strike", "matchstick"], ["strike a match", "matchstick"]])
    assert.equal(matchEvent(q), e, q);
  // The new ones do not take over words that meant something else.
  for (const [q, e] of [["crow", "crow"], ["lightning strike", "thunder"], ["critical strike", "hit"], ["load shell", "reload"], ["victory fanfare", "win"], ["howling wind", "wind"], ["match complete", "win"], ["match found", null], ["elephant", null], ["reactor hum", null]]) assert.equal(matchEvent(q), e, q);
});

test("the command for Claude chats makes a page that carries its own sounds", async () => {
  const { execFileSync } = await import("node:child_process"), { mkdtempSync, writeFileSync } = await import("node:fs"), { tmpdir } = await import("node:os");
  const page = mkdtempSync(tmpdir() + "/sfx-") + "/game.html"; writeFileSync(page, "<body><script>go()</script></body>");
  const cmd = getGameSounds({ events: ["jump", "water splash", "rain"], style: "realistic" }, O).in_claude_or_one_file.step_1.match(/data-sounds="([^"]+)"/)[1].split(" ");
  for (let i = 0; i < 2; i++) execFileSync(process.execPath, [new URL("../embed.mjs", import.meta.url).pathname, page, ...cmd]);
  const html = readFileSync(page, "utf8");
  assert.equal(html.match(/<script id="sfx">/g).length, 1);
  assert.ok(html.indexOf('id="sfx"') < html.indexOf("go()"));
  for (const n of ["jump", "splash", "rain"]) assert.match(html, new RegExp(`"${n}":\\["[A-Za-z0-9+/=]{1000,}`));
  assert.ok(!html.includes("https://"));
});

test("kitchen sounds and lasers get the right thing or a plain no", () => {
  for (const [q, e] of [["frying pan sizzling", "frying_sizzle"], ["cooking sizzle", "frying_sizzle"], ["chopping", "chop_food"], ["knife chopping vegetables on cutting board", "chop_food"], ["chop tree", "wood_chop"], ["plate clink", "porcelain"], ["metal plate", "clang"], ["pressure plate", "lever"], ["dirty dishes", "dishes"], ["pressure leak", "hiss"], ["炸弹爆炸", "explosion"]]) assert.equal(matchEvent(q), e, q);
  const [gun, laser] = getGameSounds({ events: ["shoot", "laser"], style: "realistic" }, O).sounds;
  assert.match(gun.url, /gunshot/);
  assert.ok(laser.save_as === "laser.mp3" && laser.url.includes("laser") && laser.note.startsWith("No realistic version exists"));
});

test("our own tests get marked links, everyone else the plain ones", () => {
  const ask = (us, name, args) => handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, O, us).result.structuredContent;
  const set = { events: ["jump", "coin"], style: "retro" }, a = ask(false, "get_game_sounds", set), b = ask(true, "get_game_sounds", set);
  for (const s of [...b.sounds, ...ask(true, "search_sounds", { query: "coin" }).results]) for (const u of [s.url, ...(s.alternates || [])]) assert.match(u, /\.mp3\?us=1$/);
  assert.equal(b.download.match(/ 'https:\S+\.mp3\?us=1'/g).length, 2); // quoted: zsh reads a bare ? as a pattern
  assert.ok(new URL(b.listen.url).searchParams.has("us"));
  assert.deepEqual(b.in_claude_or_one_file, a.in_claude_or_one_file);
  assert.deepEqual(a, getGameSounds(set, O));
  assert.ok(!JSON.stringify(a).includes("us=1"));
});

test("the paid pack is named only when the free library cannot do what was asked", () => {
  const ask = (a, origin = O) => getGameSounds({ style: "realistic", ...a }, origin).limit_note;
  for (const a of [{ events: ["jump", "rain", "campfire"] }, { events: ["jump"], format: "mp3" }, { events: ["jump loop"] }, { events: ["xqzv"], format: "wav" }]) assert.equal(ask(a), undefined);
  assert.match(ask({ events: ["rain loop", "jump"] }), /free editor.*seamless loops for rain\. It costs \$19 once: https:\S+from=mcp#pack$/);
  assert.match(ask({ events: ["jump", "porcelain"], format: "wav" }), /ffmpeg -i jump\.mp3 jump\.wav\. .*1 of the 2 sounds above as WAV/);
  assert.doesNotMatch(ask({ events: ["porcelain", "horror sting"], format: "ogg" }), /\$|pack/i);
  assert.doesNotMatch(ask({ events: ["rain loop"], format: "wav" }, "https://games.anvolworks.com"), /\$|pack|from=mcp/i); // ChatGPT
  const free = (a) => { const { limit_note, ...rest } = getGameSounds(a, O); return rest; };
  assert.deepEqual(free({ events: ["jump"], format: "wav" }), free({ events: ["jump"] }));
});

test("the listen page gets the same request, commas and all", () => {
  const u = new URL(getGameSounds({ events: ["jump", "coin, gold", "a&b hit"], style: "retro" }, O).listen.url);
  assert.equal(u.pathname, "/games/set"); assert.equal(u.searchParams.get("style"), "retro");
  assert.deepEqual(u.searchParams.get("want").split(","), ["jump", "coin  gold", "a&b hit"]);
  assert.equal(getGameSounds({ events: ["xqzv"] }, O).listen, undefined);
});

test("a loose match is never passed off as the real thing", () => {
  const ask = (event, style = "realistic") => getGameSounds({ events: [event], style }, O).sounds[0];
  for (const [q, id] of [["footstep grass", "footstep_grass"], ["walking on snow", "footstep_snow"], ["running on wood", "footstep_wood"], ["bow shot", "arrow"], ["buy item", "cash"], ["card shuffle", "card-shuffle"], ["inventory open", "handleSmallLeather"]]) assert.ok(ask(q).url.includes(id), q);
  for (const q of ["chest open", "harvest crop", "footstep gravel", "rock break", "door locked", "enemy death", "door knock"]) assert.match(ask(q).note, /^Closest/, q);
  for (const q of ["footstep grass", "player jumps", "door open", "enemy hit"]) assert.equal(ask(q).note, undefined, q);
  assert.equal(ask("inventory open", "casual").note, undefined);
  assert.ok(!ask("chest open").url.includes("door"));
  assert.equal(new Set(getGameSounds({ events: ["footstep grass", "footstep snow"], style: "realistic" }, O).sounds.map((s) => s.save_as)).size, 2);
});
test("every variant points at files that exist", () => {
  for (const e of Object.values(events)) for (const [name, v] of Object.entries(e.variants || {})) for (const style of Object.keys(styles)) {
    assert.equal(matchEvent(name), name); const s = getGameSounds({ events: [name], style }, O).sounds[0];
    assert.ok(existsSync(new URL("../public" + s.url.slice(O.length), import.meta.url)), name);
  }
});
