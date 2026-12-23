#!/usr/bin/env node
// Puts sounds inside one HTML file, so the game plays them where links to other sites are blocked (Claude chats and artifacts).
// usage: node embed.mjs game.html jump=digital-audio/phaseJump1 coin=rpg-audio/handleCoins,rpg-audio/handleCoins2
// The page then has sfx("jump") and sfx("coin", 0.5). Run it again after changing the list; the old block is replaced.
import { readFileSync, writeFileSync } from "node:fs";
const [page, ...list] = process.argv.slice(2);
if (!page || !list.length) { console.error("usage: node embed.mjs game.html name=sound-id[,sound-id] ..."); process.exit(1); }
const data = Object.fromEntries(list.map((x) => {
  const [, name, ids] = x.match(/^([\w-]+)=([\w\-/,]+)$/) || [];
  if (!name) { console.error(`Cannot read "${x}". Write name=sound-id`); process.exit(1); }
  return [name, ids.split(",").map((id) => {
    try { return readFileSync(new URL(`public/sounds/${id}.mp3`, import.meta.url)).toString("base64"); } catch { console.error(`No sound called ${id}`); process.exit(1); }
  })];
}));
const block = `<script id="sfx">
// Browsers stay silent until the first click or key press, so call sfx() from the game, not on load.
const sfx = (() => {
  const data = ${JSON.stringify(data)};
  const ready = {}, turn = {}; let ctx;
  const load = (b) => ctx.decodeAudioData(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer);
  const start = () => { if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); for (const n in data) ready[n] = Promise.all(data[n].map(load)); } if (ctx.state === "suspended") ctx.resume(); };
  for (const e of ["pointerdown", "keydown"]) addEventListener(e, start, true);
  return async (name, volume = 0.6) => {
    if (!data[name]) return console.warn("No sound called " + name);
    start(); const all = await ready[name], src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = all[turn[name] = ((turn[name] ?? -1) + 1) % all.length]; gain.gain.value = volume; src.connect(gain).connect(ctx.destination); src.start();
  };
})();
</script>`;
let html = readFileSync(page, "utf8").replace(/<script id="sfx">[\s\S]*?<\/script>\n?/, "");
const at = html.search(/<script\b/i), put = at >= 0 ? at : Math.max(0, html.search(/<\/body>/i));
html = html.slice(0, put) + block + "\n" + html.slice(put);
writeFileSync(page, html);
console.log(`${Object.keys(data).join(", ")} are inside ${page} (${Math.round(html.length / 1024)} KB). Play one with sfx("${Object.keys(data)[0]}").`);
