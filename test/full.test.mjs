import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({ resolve: (s, c, n) => s.endsWith(".json") ? { ...n(s, { ...c, importAttributes: { type: "json" } }), importAttributes: { type: "json" } } : n(s, c), load: (u, c, n) => u.endsWith("/full.json") ? { format: "json", shortCircuit: true, source: JSON.stringify(LIB) } : n(u, c) });
const LIB = { "receipt printer": [[1, 1.9, "Printer"], [2, 2, "Printer two"]], "broom sweep": [[3, 3, "Broom"]], "tape peel": [[4, 1.7, "Tape"]], velcro: [[5, 2, "Velcro"]], "bullet ricochet": [[6, 1, "Ricochet"]], "truck engine": [[7, 9, "Truck"]], "body drag": [[8, 3, "Drag"]], "curtain slide": [[9, 2, "Curtain"]] };
const { handle } = await import("../src/worker.js"), { codeFor, fileFor, findFull, link, paid } = await import("../src/full.js");
const O = "https://x.test", K = "test-key", ask = (args, origin = O, key = K, name = "get_game_sounds") => handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, origin, false, key).result.structuredContent;
const FIVE = ["jump", "receipt printer", "sweeping with a broom", "tape peeling off", "velcro strap", "bullet ricochet"];

test("three are free, the rest are named with the price", () => {
  const r = ask({ events: FIVE });
  assert.deepEqual(r.from_full_library.map((s) => s.save_as), ["receipt_printer.mp3", "broom_sweep.mp3", "tape_peel.mp3"]);
  assert.deepEqual(r.in_full_library_not_free.map((s) => s.event), ["velcro strap", "bullet ricochet"]);
  assert.match(r.full_library_note, /\$19 once/); assert.match(r.full_library_note, /freesound/); assert.equal(r.missing.length, 0);
  assert.match(r.download, /broom_sweep\.mp3 https:\/\/x\.test\/full\/3-/);
  assert.ok(!JSON.stringify(r.in_full_library_not_free).includes(link(K, O, 5)));
});
test("a buyer gets all of them, a made-up code does not", () => {
  const code = codeFor(K, "cs_live_abc");
  assert.ok(paid(K, code)); assert.ok(paid(K, ` ${code.toLowerCase().replace("gs", "GS")} `));
  const r = ask({ events: FIVE, unlock: code }); assert.equal(r.from_full_library.length, 5); assert.ok(!r.full_library_note);
  const f = ask({ events: FIVE, unlock: code.slice(0, -1) + (code.endsWith("0") ? "1" : "0") }); assert.equal(f.from_full_library.length, 3); assert.ok(f.unlock_note);
  assert.ok(!paid("", "GS-0000000000000000-0000000000000000")); assert.ok(!paid(K, undefined));
});
test("only signed links open a full recording", () => {
  assert.equal(fileFor(K, new URL(link(K, O, 6)).pathname), "full/6.mp3");
  assert.equal(fileFor(K, "/full/6-0000000000000000.mp3"), null); assert.equal(fileFor(undefined, "/full/6-0000000000000000.mp3"), null);
  assert.equal(fileFor(K, "/full/p/6.mp3"), "full/p/6.mp3"); assert.equal(fileFor(K, "/full/../6.mp3"), null);
});
test("words find the right recording, or none", () => {
  for (const [q, e] of [["dragging a body", "body drag"], ["closing the curtains", "curtain slide"], ["Velcro", "velcro"], ["jump", null], ["happy music", null]]) assert.equal(findFull(q)?.name ?? null, e, q);
});
test("without the key everything is as before, and the ChatGPT address shows no price", () => {
  const r = ask({ events: FIVE }, O, ""); assert.ok(!r.from_full_library && r.missing.includes("receipt printer"));
  const g = ask({ events: FIVE }, "https://games.anvolworks.com"); assert.ok(!/\$|#pack/.test(JSON.stringify(g))); assert.deepEqual(g.missing, ["velcro strap"]);
  assert.match(ask({ query: "broom" }, O, K, "search_sounds").in_full_library, /broom sweep/);
});
test("a buyer's listen page opens the same sounds, for that set only", () => {
  const r = ask({ events: FIVE, unlock: codeFor(K, "cs_live_abc") }), pass = new URL(r.listen.url).searchParams.get("unlock");
  assert.match(pass, /^SET-/); assert.equal(ask({ events: FIVE, unlock: pass }).from_full_library.length, 5); assert.equal(ask({ events: [...FIVE, "truck engine"], unlock: pass }).from_full_library.length, 3);
  assert.ok(!ask({ events: FIVE }).listen.url.includes("unlock"));
});
test("a broken store gives a 404 for that file, and the ChatGPT address has no pages of its own", async () => {
  const w = (await import("../src/worker.js")).default, env = { FULL_KEY: K, FULL: { get: async () => { throw new Error("down"); } } };
  assert.equal((await w.fetch(new Request(link(K, "https://anvolworks.com/games", 5)), env, { waitUntil() {} })).status, 404);
  for (const p of ["/", "/games/", "/set?want=a", "/games/set?want=a"]) assert.match((await w.fetch(new Request("https://games.anvolworks.com" + p), env, {})).headers.get("location"), /^https:\/\/anvolworks\.com\/games\/(set\?want=a)?$/, p);
});
test("a buyer can claim every recording in the real library by its name", async () => {
  const real = Object.keys(JSON.parse((await import("node:fs")).readFileSync(new URL("../full.json", import.meta.url), "utf8"))), { execFileSync } = await import("node:child_process");
  const run = `import { registerHooks } from "node:module"; registerHooks({ resolve: (s, c, n) => s.endsWith(".json") ? { ...n(s, { ...c, importAttributes: { type: "json" } }), importAttributes: { type: "json" } } : n(s, c) });
    const { getGameSounds } = await import(${JSON.stringify(new URL("../src/worker.js", import.meta.url).href)}), { codeFor } = await import(${JSON.stringify(new URL("../src/code.js", import.meta.url).href)});
    for (const e of ${JSON.stringify(real)}) if (getGameSounds({ events: [e], unlock: codeFor("k", "s") }, "https://x", "k").from_full_library?.[0].save_as !== e.replace(/ /g, "_") + ".mp3") console.log(e);`;
  assert.equal(String(execFileSync(process.execPath, ["--input-type=module", "-e", run])), "");
});
test("asking twice is not a missing sound, and a blank does not close the listen page", () => {
  const r = ask({ events: ["receipt printer", "receipt printer"] }); assert.equal(r.from_full_library.length, 1); assert.equal(r.missing.length, 0);
  const code = codeFor(K, "cs_live_abc"), pass = new URL(ask({ events: [...FIVE, " "], unlock: code }).listen.url).searchParams.get("unlock"); assert.equal(ask({ events: FIVE, unlock: pass }).from_full_library.length, 5);
});
