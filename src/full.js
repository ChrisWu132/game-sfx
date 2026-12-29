// The full library: real recordings for things the free one lacks. Three per set are free, the rest come with the $19 purchase.
// full.json: { event: [[recording id, seconds, original title], ...] }, built by the private repo. The files are in R2, not in this repo.
import { codeFor, paid, sign } from "./code.js";
import { RULES } from "./rules.js";
import full from "../full.json";

export const FREE = RULES.first, PRICE = "$19 once", BUY = "https://anvolworks.com/games/?from=mcp#pack";
export { codeFor, paid };
export const size = Object.keys(full).length;
// The listen page of a buyer's set opens the same sounds as the answer did, without the buyer's code in the address.
export const passFor = (key, want) => `SET-${sign(key, "set:" + [...new Set(want.map((w) => w.replace(/,/g, " ").trim().toLowerCase()).filter(Boolean))].join(","))}`;
export const link = (key, origin, id) => `${origin}/full/${id}-${sign(key, "file:" + id)}.mp3`;
// "/full/123-<signature>.mp3" is a file someone was given; "/full/p/123.mp3" is the rough copy anyone can listen to.
export function fileFor(key, path) {
  const m = /^\/full\/(?:p\/(\d+)|(\d+)-([0-9a-f]{16}))\.mp3$/.exec(path);
  return !m ? null : m[1] ? `full/p/${m[1]}.mp3` : key && sign(key, "file:" + m[2]) === m[3] ? `full/${m[2]}.mp3` : null;
}

const SMALL = new Set("a an the of on in into to at for from with and or by up down out off over is are get gets my your his her its when while player enemy sound sounds sfx effect effects noise game loop ambient ambience being some".split(" "));
const SAME = { tyre: "tire", footstep: "footsteps", fridge: "refrigerator", vacuuming: "vacuum", sweeping: "sweep", dragging: "drag", chopping: "chop", stirring: "stir", ripping: "tear", rip: "tear", tearing: "tear", ripped: "tear", shutting: "close", shut: "close", smash: "break", smashing: "break", vomit: "puke", gunshot: "shot", teleporter: "teleport" };
const stem = (w) => { w = SAME[w] || w; return (w.length > 4 ? w.replace(/(ing|ers|er|ed|es|s|e|y)$/, "").replace(/([^aeiouls])\1$/, "$1") : w.length > 3 ? w.replace(/s$/, "") : w); };
const cut = (t) => [...new Set((String(t).toLowerCase().match(/[a-z]+|\d+/g) || []).filter((w) => !SMALL.has(w)).map(stem))];
const WEAK = new Set("music background handle handled handles sticky stick ping blocked block vinyl reflect floor wood wooden metal water".split(" ").map(stem)); // too general to match on their own
const all = Object.keys(full).map((name) => ({ name, ws: cut(name) })), seen = {};
for (const e of all) for (const w of e.ws) seen[w] = (seen[w] || 0) + 1;

// exact: every word of the request is in the event's name, or the other way round. Otherwise one unusual word in common is enough, and the answer names the recording.
export function findFull(text, exact = false) {
  const ws = cut(text), named = String(text).toLowerCase().trim(); let best = Object.hasOwn(full, named) ? named : null, top = best ? Infinity : 0;
  if (!ws.length && !best) return null;
  for (const e of all) {
    const both = e.ws.filter((w) => ws.includes(w)), whole = both.length && (both.length === e.ws.length || (both.length === ws.length && !both.every((w) => WEAK.has(w))));
    if (!both.length || (!whole && (exact || !both.some((w) => w.length > 3 && !WEAK.has(w) && seen[w] <= 3)))) continue;
    const score = both.reduce((n, w) => n + 1 / seen[w], 0) + both.length * 2 + (whole ? 3 : 0) - (ws.length + e.ws.length - both.length * 2) * .5;
    if (score > top) [best, top] = [e.name, score];
  }
  return best && { name: best, takes: full[best].map(([id, seconds, title]) => ({ id, seconds, title })) };
}
