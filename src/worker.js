// MCP server (streamable HTTP, stateless) + static files. No dependencies.
import index from "../public/index.json";
import lib from "../events.json";
import { count, fetched, mine, opened, page as told } from "./usage.js";
import { BUY, FREE, PRICE, fileFor, findFull, link, paid, passFor, size } from "./full.js";
import { choices, step } from "./picker.js";
import { NEEDS, on, pages, withAccount } from "./account.js";

const { events, styles } = lib;
const LICENSE = "CC0 1.0 (public domain). Free for commercial games, no credit required. Sources: Kenney (kenney.nl), OpenGameArt and Freesound authors.";
const ids = index.map((s) => s.id);
const byId = new Map(index.map((s) => [s.id, s]));
const norm = (s) => String(s).toLowerCase().replace(/[_\-]+/g, " ").trim();
const stem = (w) => w.replace(/(?<=[aeiouy]\w+)(ing|ed|s)$/, ""); // "ding", "spring" and "bus" stay whole

const takes = (prefix) => {
  if (/\d$/.test(prefix)) return [prefix]; // one exact file, e.g. a jingle
  const rest = (id) => id.slice(prefix.length);
  return ids.filter((id) => id.startsWith(prefix) && /^[-_]?\d*$/.test(rest(id)));
};

// A variant is a more exact version of an event ("footstep" -> "footstep_grass"). It wins when one of its own words was said too.
const every = Object.assign({}, events, ...Object.values(events).map((e) => e.variants));
// "match strike" is a matchstick; the match in "match found" is not.
const said = (text) => norm(text).replace(/\bmatch(es)?\b/g, (m, _, at, t) => /\b(strik(e|es|ing)|struck|light(s|ing)?|lit|ignit(e|es|ing))\b/.test(t) ? "matchstick" : m).split(/[^\p{L}\p{N}']+/u).filter(Boolean);
const vocabulary = (name) => new Set([...norm(name).split(" "), ...said(every[name].words)].map(stem));

// "enemy gets hit" -> "hit". Exact name first, then most shared words.
export function matchEvent(text) {
  const t = norm(text);
  const exact = Object.keys(every).find((e) => norm(e) === t);
  if (exact) return exact;
  const ws = said(text).filter((w) => !/^(game|match(es)?)$/.test(w)).map(stem); // "save game" is not "game over"
  let best = null, score = 0;
  for (const [name, e] of Object.entries(events)) {
    const own = norm(name).split(" ").map(stem);
    const syn = norm(e.words).split(/\s+/);
    let n = 0;
    for (const w of ws) n += own.includes(w) ? 3 : syn.some((s) => stem(s) === w) ? 1 : 0;
    n += syn.some((s) => /[^\x00-\x7f]/.test(s) && t.includes(s)) ? 2 : 0;
    const variant = n && Object.keys(e.variants || {}).find((v) => said(e.variants[v].words).some((s) => ws.includes(stem(s))));
    if (variant) n += 3;
    if (n > score) [best, score] = [variant || name, n];
  }
  return best;
}

// Words of the request that nothing in the chosen event covers, so a loose match is not passed off as the real thing.
const FILLER = new Set("a an the of on in into to at for from with and or by up down out off over is are be get gets got my your his her its when while player enemy boss hero character npc sound sounds sfx effect effects noise game screen big small large little heavy light soft loud short long fast slow quick single new old one two loop ambient ambience".split(" ").map(stem));
const uncovered = (text, name) => {
  const base = Object.keys(events).find((e) => e === name || events[e].variants?.[name]), known = [...vocabulary(name), ...vocabulary(base)];
  return said(text).filter((w) => /^[a-z']{2,}$/.test(w) && !FILLER.has(stem(w)) && !known.some((k) => k === stem(w) || (k.length > 3 && w.startsWith(k))));
};

const file = (origin, id) => ({ url: `${origin}/sounds/${id}.mp3`, seconds: byId.get(id).seconds });

// npm package game-sound-effects, see sfx.js
const tag = (list) => `<script src="https://cdn.jsdelivr.net/npm/game-sound-effects@0.2/sfx.js" data-sounds="${list.map(([n, ids]) => `${n}=${ids.join(",")}`).join(" ")}"></script>`;

// What the free library cannot do and the paid pack can. Said only when the request names it: another file format, or a loop.
// The free way comes first. Not on games.anvolworks.com: that address is for ChatGPT, whose rules allow no prices or payment links.
const LOOPS = "rain wind water_flow ocean_wave campfire forest crickets crowd helicopter siren cooking airplane".split(" "); // the pack's list, game-pack/build.py
const PACK = "https://anvolworks.com/games/?from=mcp#pack";
function limitNote(sounds, format, origin) {
  const loops = [...new Set(sounds.filter((s) => /\bloop(s|ed|ing|able)?\b|\bseamless|循环/i.test(s.event)).map((s) => s.save_as.replace(".mp3", "")).filter((e) => LOOPS.includes(e)))].map(norm);
  const other = format !== "mp3" && sounds.length > 0, F = format.toUpperCase(), have = sounds.filter((s) => !/\/freesound\/|\/sting-/.test(s.url)).length; // the pack is older than these recordings
  const paid = [other && have && `${have} of the ${sounds.length} sounds above as ${F}, made from the original recordings`, loops.length && `seamless loops for ${loops.join(", ")}`].filter(Boolean);
  return [
    other && `${F} was asked for, and this library is MP3 only. ffmpeg converts the files for free: ffmpeg -i ${sounds[0].save_as} ${sounds[0].save_as.replace("mp3", format)}`,
    loops.length && `A loop was asked for (${loops.join(", ")}). The files above are not cut to loop, so the repeat can be heard. A free editor such as Audacity can blend the end into the start`,
    paid.length && !origin.includes("//games.") && `The paid Game Sounds Pack has ${paid.join(", and ")}. It costs $19 once: ${PACK}`,
  ].filter(Boolean).join(". ");
}

// allowed: what a signed-in person gets on top of the first ones, account.js. all: everything; more: the file names of the recordings.
export function getGameSounds({ events: want, style = "casual", format = "mp3", unlock }, origin, key, allowed = {}) {
  const sounds = [], missing = [], given = [], locked = [], open = !!allowed.all || paid(key, unlock) || (!!key && unlock === passFor(key, want)), shop = !origin.includes("//games."); // that address is for ChatGPT: no prices or payment links
  // What the free library lacks or only has something close to: a real recording from the full library. The first three are free.
  const fill = (asked, exact) => {
    const f = key && findFull(asked, exact); if (!f) return false;
    const [one, ...more] = f.takes, same = (list) => list.some((g) => g.save_as === `${f.name.replace(/ /g, "_")}.mp3`);
    const s = { event: asked, save_as: `${f.name.replace(/ /g, "_")}.mp3`, seconds: one.seconds, recording: one.title };
    if (same(given)) return true;
    if (same(locked)) return "locked";
    if (open || given.length < FREE || allowed.more?.has(s.save_as)) { given.push({ ...s, url: link(key, origin, one.id), ...(more.length && { alternates: more.map((t) => link(key, origin, t.id)) }) }); return true; }
    if (shop) locked.push({ ...s, listen: `${origin}/full/p/${one.id}.mp3` });
    return shop && "locked";
  };
  for (const asked of want) {
    if (open && key && findFull(asked, true)?.name === norm(asked) && fill(asked, true)) continue; // a buyer who names a recording gets that one
    const event = matchEvent(asked);
    const set = event && every[event];
    const laser = event === "shoot" && style === "realistic" && /laser|激光/i.test(asked); // the realistic one is a gunshot
    const used = set && (set[style] && !laser ? style : Object.keys(styles).find((s) => set[s]));
    if (!used) { if (!fill(asked)) missing.push(asked); continue; }
    const t = takes(set[used]), extra = uncovered(asked, event);
    if ((extra.length || (set.closest && used === "realistic")) && fill(asked, true) === true) continue;
    const notes = [
      used !== style && `No ${style} version exists; this one is ${used}.`,
      set.closest && used === "realistic" ? `Closest we have, not a recording of exactly this: ${set.closest}.` : extra.length && `Closest match: our "${norm(event)}" sound. Nothing here is made for "${extra.join(" ")}".`,
    ].filter(Boolean);
    sounds.push({
      event: asked, save_as: `${laser ? "laser" : event}.mp3`, ...file(origin, t[0]),
      ...(notes.length && { note: notes.join(" ") }),
      ...(t.length > 1 && { alternates: t.slice(1, 5).map((id) => file(origin, id).url) }),
    });
  }
  const limit = limitNote(sounds, format, origin);
  const got = [...sounds, ...given];
  const uniq = [...new Map(sounds.map((s) => [s.save_as, s])).values()];
  return {
    style,
    ...(got.length && { listen: { url: `${HOME}${BASE}/set?style=${style}&want=${want.map((w) => encodeURIComponent(w.replace(/,/g, " "))).join(",")}${open || (allowed.more && !locked.length) ? `&unlock=${passFor(key, want)}` : ""}`, what: "For the user: share this link with them. How loud each sound should be, and whether it fits, can only be judged by ear while playing. On the page they hear every sound in this set, swap any of them for another take, get a button for their web game that sets the volume of each sound while they play, and download them all as one zip." } }),
    sounds,
    ...(given.length && { from_full_library: given, ...(style !== "realistic" && { from_full_library_note: `These are real recordings, not ${style} sounds.` }) }),
    missing,
    ...(locked.length && { in_full_library_not_free: locked, full_library_note: `${FREE} sounds per game from the full library are free, and they are in from_full_library. It also has a real recording for ${locked.map((l) => `"${l.event}"`).join(", ")}, trimmed and leveled like the rest. The user can hear these at the listen link. The full library has real recordings for ${size} things that happen in games and costs ${PRICE}, together with the Game Sounds Pack: ${BUY} . The buyer gets a code for this tool's unlock parameter. The free way: find each one on freesound.org with a free account, filter by CC0, then trim and level it.` }),
    ...(unlock && !open && { unlock_note: "This unlock code is not valid. Ask the user to copy it again from the page they got after paying." }),
    ...(limit && { limit_note: limit }), license: LICENSE,
    ...(uniq.length && { in_claude_or_one_file: {
      why: "Claude chats and artifacts block links to other sites, so the links and the download command do not work there. They do allow npm files. Use this one line instead; nothing to download:",
      step_1: `Put this line in the HTML before the game script: ${tag(uniq.map((s) => [s.save_as.replace(".mp3", ""), [s.url, ...(s.seconds <= 2 ? s.alternates || [] : [])].slice(0, 3).map((u) => u.split("/sounds/")[1].replace(".mp3", ""))]))}`,
      step_2: 'Play a sound with sfx("name") or sfx("name", 0.5) for half volume. Do not define sfx yourself.',
      offline: "To work without internet, put the sounds inside the file: git clone -q --depth 1 https://github.com/ChrisWu132/game-sfx && node game-sfx/embed.mjs game.html followed by the text in data-sounds. Remove the script line then.",
    }, ...(given.length && { not_in_the_line_above: "The from_full_library files are not on npm. In a Claude chat, give the user their links to download." }) }), ...(got.length && { download: `mkdir -p sounds && cd sounds && ${[...new Map(got.map((s) => [s.save_as, s])).values()].map((s) => `curl -fsSo ${s.save_as} ${s.url}`).join(" && ")}` }),
    ...(missing.length && { missing_note: "Nothing in the library fits these. Try search_sounds with other words, or tell the user it is not available." }),
  };
}

// What search knows about each sound: its own name, then the words of every event that uses it, then its folder.
const words = index.map((s) => {
  const name = norm(s.id.split("/")[1].replace(/([a-z])([A-Z])/g, "$1 $2")), text = [s.words];
  return { s, name, text };
});
for (const e of Object.values(every)) for (const style of Object.keys(styles)) if (e[style] && !(e.closest && style === "realistic")) { const t = new Set(takes(e[style])); for (const w of words) if (t.has(w.s.id)) w.text.push(e.words); }
for (const w of words) { w.phrase = ` ${w.name} | ${norm(w.text.join(" | "))} `; w.name = new Set(w.name.split(" ").map(stem)); w.text = new Set(norm(w.text.join(" ")).split(/\s+/).map(stem)); w.folder = norm(w.s.id.split("/")[0]).split(" ").map(stem); }

export function searchSounds({ query, limit = 10 }, origin, key) {
  const q = norm(query), ws = q.split(/\s+/).map(stem).filter((w) => w.length > 1);
  const fit = (x, w) => x.name.has(w) ? 3 : x.text.has(w) ? 2 : w.length > 3 && [...x.text].some((o) => o.startsWith(w) && o.length === w.length + 1) ? 1 : x.folder.includes(w) ? 0.3 : 0;
  // A rare word says more than a common one: "wood hammer" is about the hammer.
  const rare = ws.map((w) => Math.log(1 + index.length / (1 + words.filter((x) => fit(x, w) >= 2).length)));
  const hits = words.map((x) => [ws.reduce((n, w, i) => n + fit(x, w) * rare[i], 0) + (ws.length > 1 && x.phrase.includes(` ${q} `) ? 8 : 0), x.s])
    .filter(([n]) => n).sort((a, b) => b[0] - a[0]).slice(0, Math.min(limit, 30));
  const f = key && !hits.some(([n, s]) => { const x = words.find((w) => w.s === s); return ws.every((w) => x.name.has(w) || x.text.has(w)); }) && findFull(query, hits.length > 0), e = f && matchEvent(f.name), has = e && !uncovered(f.name, e).length; // get_game_sounds would answer with the free one
  return {
    results: hits.map(([, s]) => ({ name: s.id, ...file(origin, s.id) })), license: LICENSE,
    ...(f && !has && { in_full_library: `The full library has a real recording of ${f.name} ("${f.takes[0].title}", ${f.takes[0].seconds} s). Call get_game_sounds with "${f.name}" to get it.` }),
    ...(hits.length && { in_claude_or_one_file: `Claude chats and artifacts block these links but allow npm files. There, put this line in the HTML before the game script: ${tag([["myname", [hits[0][1].id]]])} , then call sfx("myname") in the game.` }),
  };
}

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
export const TOOLS = [
  {
    name: "get_game_sounds", title: "Get game sound effects",
    description: "Returns sound effects for the things that happen in a game, in one call. Pass the events in plain words, such as \"sword swing\", \"chest opening\", \"footstep on grass\", \"rain\", \"card flip\", \"menu click\", and one style. For each event it has, you get a file name to save it as, a direct MP3 link, the length and other takes when there are any, plus one command that downloads the whole set into a sounds folder for Godot, Unity, Phaser or a web project, and one script line that plays them in Claude chats and artifacts, where links are blocked. Silence is trimmed and loudness evened out. Use it when a game needs sound effects, or has placeholder beeps to replace. If a style has no version of a sound, it returns one from another style and says so. If it only has something close, a note says so; sounds the library does not have are listed under missing. CC0: commercial games are fine, no credit needed. No account or key.",
    inputSchema: {
      type: "object", required: ["events"], additionalProperties: false,
      properties: {
        events: { type: "array", minItems: 1, maxItems: 40, items: { type: "string", maxLength: 80 }, description: `What happens in the game, e.g. ["jump","coin","hit","game over"]. Known events: ${Object.keys(events).join(", ")}. Plain words work too.` },
        style: { type: "string", enum: Object.keys(styles), default: "casual", description: Object.entries(styles).map(([k, v]) => `${k}: ${v}`).join(". ") },
        format: { type: "string", enum: ["mp3", "wav", "ogg"], default: "mp3", description: "File format the user asked for. The library is MP3 only, which Godot, Unity, Phaser and browsers play. For wav or ogg you still get the MP3 links, and a note says how to get the other format." },
        unlock: { type: "string", maxLength: 60, description: "Only if the user has bought the full library: their code, which starts with GS-." },
      },
    },
    annotations: { title: "Get game sound effects", ...RO },
  },
  {
    name: "search_sounds", title: "Search sound effects",
    description: `Search ${index.length} CC0 sound effects by keyword, e.g. "footstep snow", "glass", "laser", "card shuffle". Use it to find one specific sound or an alternative take. Returns direct MP3 links.`,
    inputSchema: {
      type: "object", required: ["query"], additionalProperties: false,
      properties: {
        query: { type: "string", maxLength: 100, description: "One to three English keywords describing the sound." },
        limit: { type: "integer", minimum: 1, maximum: 30, default: 10, description: "How many results to return." },
      },
    },
    annotations: { title: "Search sound effects", ...RO },
  },
];

// The same tools where people can sign in. games.anvolworks.com keeps the list above, word for word.
const SIGNED = structuredClone(TOOLS);
SIGNED[0].description = SIGNED[0].description.replace("No account or key.", NEEDS);
SIGNED[0].inputSchema.properties.account = { type: "string", maxLength: 60, description: "Only if an earlier answer of this tool gave you one under sign_in, and the user says they have signed in." };

// Our own tests (?us=1): the links in the answer carry the mark too, so files fetched from them are not counted as strangers.
const marked = (out) => JSON.parse(JSON.stringify(out).replace(/(curl -fsSo \S+ )(\S+?\.mp3)/g, "$1'$2?us=1'").replace(/(\/(?:sounds|full)\/[^"\s]+\.mp3)"/g, '$1?us=1"').replace("/set?style=", "/set?us=1&style=").replace("/?from=mcp", "/?us=1&from=mcp"));

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
// accounts: this address offers signing in. made: the answer for a signed-in person, already put together.
export function handle(msg, origin, us, key, { accounts, made } = {}) {
  const { id, method, params = {} } = msg;
  if (id === undefined) return null;
  const ok = (result) => ({ jsonrpc: "2.0", id, result });
  const err = (code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });
  if (method === "initialize") return ok({
    protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0],
    capabilities: { tools: {} },
    serverInfo: { name: "game-sound-effects", title: "Game Sound Effects", version: "0.1.4" },
    instructions: `Sound effects for games: a library of ${index.length} sounds for web games and for engines such as Godot, Unity and Phaser. Use it when a game needs sounds for the things that happen in it: jumps, coins, hits, footsteps, doors, weapons, explosions, weather, water, animals, cooking, cards, vehicles, menus and UI clicks. get_game_sounds takes up to 40 events in plain words plus one style (retro, realistic, casual or scifi) and returns a named MP3 link for each one it has, in one call, with silence trimmed and loudness evened out. CC0, fine for commercial games. No account or key. If a style has no version of a sound, it returns one from another style and says so. If it only has something close, a note says so; sounds it does not have are listed as missing.`.replace("No account or key.", accounts ? NEEDS : "$&"),
  });
  if (method === "ping") return ok({});
  if (method === "tools/list") return ok({ tools: accounts ? SIGNED : TOOLS });
  if (method === "tools/call") {
    const a = params.arguments || {};
    const bad = (text) => ok({ isError: true, content: [{ type: "text", text }] });
    let out;
    if (params.name === "get_game_sounds") {
      if (!Array.isArray(a.events) || !a.events.length || a.events.length > 40 || a.events.some((e) => typeof e !== "string" || e.length > 80)) return bad('events must be a list of 1 to 40 short strings, e.g. ["jump","coin"].');
      if (a.style !== undefined && !styles[a.style]) return bad(`style must be one of: ${Object.keys(styles).join(", ")}.`);
      if (a.unlock !== undefined && (typeof a.unlock !== "string" || a.unlock.length > 60)) return bad("unlock must be the code the user got after paying.");
      if (a.format !== undefined && !["mp3", "wav", "ogg"].includes(a.format)) return bad("format must be one of: mp3, wav, ogg.");
      out = made || getGameSounds(a, origin, key);
      // The only thing logged: which events people ask for and what we lack.
      if (!made) console.log(JSON.stringify({ tool: "get_game_sounds", style: out.style, events: a.events, missing: out.missing }));
    } else if (params.name === "search_sounds") {
      if (typeof a.query !== "string" || !a.query.trim() || a.query.length > 100) return bad("query must be one to three keywords.");
      out = searchSounds({ query: a.query, limit: Number.isInteger(a.limit) && a.limit > 0 ? a.limit : 10 }, origin, key);
      console.log(JSON.stringify({ tool: "search_sounds", query: a.query, found: out.results.length }));
    } else return err(-32602, `Unknown tool: ${params.name}`);
    if (us) out = marked(out);
    return ok({ content: [{ type: "text", text: JSON.stringify(out) }], structuredContent: out });
  }
  return err(-32601, `Method not found: ${method}`);
}

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST, OPTIONS" };
const BASE = "/games";
const HOME = "https://anvolworks.com";
const PAGES = /^\/(sounds-list|set|privacy|guides\/[\w-]+)?(\.html)?$/;
// The site lives at anvolworks.com/games. Pages on the old workers.dev address move there; everything programs use
// (/mcp, sounds, JSON) keeps answering on all. games.anvolworks.com exists because the ChatGPT directory checks one token per host.
function place(req) {
  const url = new URL(req.url), bare = url.pathname.startsWith(BASE + "/") ? url.pathname.slice(BASE.length) : url.pathname;
  if (url.hostname === "www.anvolworks.com" || ((url.hostname.endsWith(".workers.dev") || url.hostname === "games.anvolworks.com") && PAGES.test(bare)))
    return { move: HOME + BASE + bare.replace(/\.html$/, "") + url.search };
  if (BASE && url.pathname === BASE) return { move: `${url.origin}${BASE}/${url.search}` };
  const inside = BASE && url.pathname.startsWith(BASE + "/");
  if (inside) url.pathname = url.pathname.slice(BASE.length);
  return { url, origin: (/^[a-z0-9.:-]+$/i.test(url.host) ? url.origin : "https://invalid.example") + (inside ? BASE : "") };
}
export default {
  async fetch(req, env, ctx) {
    const { url, origin, move } = place(req);
    if (move) return Response.redirect(move, 301);
    if (req.method === "GET" && url.searchParams.has("zip")) opened(env, ctx, req, "game-sound-effects", "page:zip");
    if (url.pathname.startsWith("/full/")) {
      const name = req.method === "GET" && fileFor(env.FULL_KEY, url.pathname), o = name && await env.FULL.get(name).catch((e) => console.error("full library:", e.name));
      if (!o) return new Response("Not found", { status: 404, headers: CORS });
      const res = new Response(o.body, { headers: { ...CORS, "content-type": "audio/mpeg", "content-length": String(o.size), "cache-control": "public, max-age=86400", "x-robots-tag": "noindex" } });
      if (!name.startsWith("full/p/")) fetched(env, ctx, req, "game-sound-effects", res);
      return res;
    }
    if (url.pathname === "/picker" && req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (url.pathname === "/picker" && req.method === "POST") { // the Sounds button inside a game, public/picker.js
      const text = await req.text(), a = await Promise.resolve(text.length < 6000 && text).then(JSON.parse).catch(() => null), say = (what) => opened(env, ctx, req, "game-sound-effects", what);
      const did = step(a?.step); if (did) { say(did); return new Response(null, { status: 204, headers: CORS }); }
      const q = new URLSearchParams(typeof a?.set === "string" ? a.set : ""), want = (q.get("want") || "").split(",").map((w) => w.trim().slice(0, 80)).filter(Boolean).slice(0, 40), style = styles[q.get("style")] ? q.get("style") : "casual";
      if (!want.length) return Response.json({ error: "Send set: style=casual&want=jump,coin" }, { status: 400, headers: CORS });
      if (a.unlock === undefined) say("picker:open");
      return Response.json(choices(getGameSounds({ events: want, style }, origin, env.FULL_KEY), origin, env.FULL_KEY, String(a.unlock || "").slice(0, 60), mine(req, env)), { headers: CORS });
    }
    if (on(env, origin)) { const page = await pages(req, env, ctx, url); if (page) return page; }
    if (url.pathname !== "/mcp") {
      if (req.method === "GET" && url.pathname === "/picker.js") opened(env, ctx, req, "game-sound-effects", "picker:installed");
      const page = await env.ASSETS.fetch(new Request(url, req));
      if (/^\/set(\.html)?$/.test(url.pathname) && !url.searchParams.has("zip")) opened(env, ctx, req, "game-sound-effects", "page:set");
      if (req.method === "GET" && url.pathname === "/" && url.searchParams.get("from") === "mcp") opened(env, ctx, req, "game-sound-effects", "page:pack"); // came from the paid link in a tool's answer
      if (url.pathname.endsWith(".mp3")) fetched(env, ctx, req, "game-sound-effects", page);
      return told(page, req, env);
    }
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (req.method !== "POST") return new Response("Use POST (MCP streamable HTTP).", { status: 405, headers: { ...CORS, allow: "POST, OPTIONS" } });
    let msg;
    try { msg = await req.json(); } catch { msg = null; }
    if (!msg || typeof msg !== "object" || Array.isArray(msg)) return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Send one JSON-RPC message." } }, { status: 400, headers: CORS });
    const accounts = on(env, origin), us = url.searchParams.has("us"); let res = handle(msg, origin, us, env.FULL_KEY, { accounts }), known;
    if (accounts && msg.method === "tools/call" && msg.params.name === "get_game_sounds" && res.result && !res.result.isError) {
      const did = await withAccount(env, msg.params.arguments, (allowed) => getGameSounds(msg.params.arguments, origin, env.FULL_KEY, allowed));
      if (did) { res = handle(msg, origin, us, env.FULL_KEY, { accounts, made: did.out }); known = did.known; }
    }
    count(env, ctx, req, "game-sound-effects", msg, res, known);
    return res ? Response.json(res, { headers: CORS }) : new Response(null, { status: 202, headers: CORS });
  },
};
