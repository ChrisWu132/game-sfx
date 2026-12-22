// Writes the page with every game event, the sitemap and llms.txt into public/. Run with `npm run page`.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const { events, styles } = JSON.parse(readFileSync("events.json", "utf8")), index = JSON.parse(readFileSync("public/index.json", "utf8"));
const HOST = "https://game-sfx.chriswhp04.workers.dev", REPO = "https://github.com/ChrisWu132/game-sfx";
const cap = (s) => s[0].toUpperCase() + s.slice(1), esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;"), pre = (s) => `<pre>${esc(s.trim())}</pre>`;
// Same rule as the server: one exact file, or every numbered take of it.
const takes = (p) => index.filter((s) => (/\d$/.test(p) ? s.id === p : s.id.startsWith(p) && /^[-_]?\d*$/.test(s.id.slice(p.length)))).slice(0, 5);

const ABOUT = {
  jump: ["Jump", "Players hear this more than anything else in a platformer. Pick a short one, and play it on the button press, not when the feet leave the ground."],
  land: ["Landing", "Play it when the character touches the ground. Scale the volume with the fall height and small hops stay quiet."],
  coin: ["Coin", "Coins come in rows. Raise the pitch a little for each one collected in quick succession, and reset it after half a second."],
  powerup: ["Power-up", "Longer than a coin, so the player knows this one matters. Lower the music while it plays."],
  hit: ["Hit", "Play it on contact, together with a few frames of freeze or a flash. Rotate between the takes so a combo does not sound like a machine."],
  hurt: ["Hurt", "It must be easy to tell apart from hitting an enemy. Use a different sound, not a quieter one."],
  game_over: ["Game over", "Stop the music first. The silence before it does half the work."],
  win: ["Win", "For the end of a level or a match. Let it finish before the next screen makes a sound."],
  shoot: ["Shoot and laser", "Fast weapons repeat many times a second. Use a short file and vary the pitch by a few percent on each shot."],
  explosion: ["Explosion", "Limit how many can play at once. Three or four together already sound like a big blast; ten only distort."],
  footstep: ["Footstep", "Tie it to the frames where a foot lands, not to a timer. Never play the same take twice in a row."],
  door_open: ["Door open", "Start it with the first frame of the animation."],
  door_close: ["Door close", "The loud part is the door meeting the frame. Line that up with the end of the animation."],
  sword: ["Sword", "Two moments: the swing always makes a sound, the hit only on contact. Keep them as separate files."],
  item_pickup: ["Item pickup", "Softer than a coin. It says \"this is in your bag\", not \"you scored\"."],
  break: ["Break and shatter", "For crates, glass and pots. Rotate the takes when several break together."],
  mine: ["Mining", "It repeats for minutes. Choose the dullest one you can stand, and vary the pitch."],
  click: ["Button click", "Play it on press, not on release, so the menu feels quick."],
  hover: ["Hover", "Quieter than the click. Skip it on touch screens, where nothing hovers."],
  confirm: ["Confirm", "For accept, save and start. Two rising notes read as \"yes\" in most games."],
  error: ["Error", "For a move that is not allowed. Short and low, so it informs without scolding."],
  card: ["Card", "Deal, place and shuffle. When dealing a hand, leave about a tenth of a second between cards."],
  dice: ["Dice", "Start it with the throw and stop the animation when the sound ends."],
  engine: ["Engine", "Loop it, and raise the pitch with speed. Fade in and out over a tenth of a second to avoid clicks."],
  shield: ["Shield", "One sound when it goes up, another when it takes a hit."],
};
const names = Object.keys(events);
for (const n of names) if (!ABOUT[n]) throw new Error(`No page text for ${n}`);

const CSS = `:root{color-scheme:light;--bg:#f4f6f1;--ink:#2e3530;--soft:#5f6962;--line:#d5dcd2;--key:#2f6b4f}*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:760px;margin:0 auto;padding:36px 24px 80px}nav{font-size:15px}h1{font-size:clamp(28px,5vw,40px);line-height:1.14;letter-spacing:-.02em;margin:28px 0 14px;text-wrap:balance}
h2{font-size:21px;margin:42px 0 8px}p{margin:0 0 12px;max-width:64ch}a{color:var(--key)}
pre{margin:12px 0 16px;padding:13px 16px;background:#e6ebe2;border-radius:8px;white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.6 ui-monospace,Menlo,monospace}
.takes{display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:8px;margin:12px 0 0}.takes div{display:grid;grid-template-columns:1fr auto;gap:2px 10px;align-items:center;font-size:15px}.takes button{font:inherit;text-align:left;padding:8px 12px;min-height:44px;color:var(--ink);background:#fff;border:1px solid var(--line);border-radius:8px;cursor:pointer}.takes button:hover{border-color:var(--key)}.takes button.on{background:var(--key);color:#fff}.takes button:focus-visible{outline:2px solid var(--key);outline-offset:2px}.takes small{grid-column:1/3;color:var(--soft)}
.more{line-height:2}footer{margin-top:52px;color:var(--soft);font-size:15px}`;
const rows = names.map((n) => {
  const seen = new Set();
  return [n, Object.keys(styles).filter((s) => events[n][s]).flatMap((s) => takes(events[n][s]).filter((t) => !seen.has(t.id) && seen.add(t.id)).map((t, i) => ({ s, i: i + 1, ...t })))];
});
const count = new Set(rows.flatMap(([, r]) => r.map((t) => t.id))).size, slug = (n) => n.replace(/_/g, "-");
const title = `${count} free game sound effects sorted by game event`, d = `Play and download CC0 sound effects for games, sorted by what happens: jump, coin, hit, game over, win, explosion, footsteps, UI clicks. With a note on when to play each one.`;
writeFileSync("public/sounds-list.html", `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="/icon.png">
<link rel="canonical" href="${HOST}/sounds-list">
<title>${title}</title>
<meta name="description" content="${d}">
<style>${CSS}</style>
<main>
<nav><a href="/">Game Sound Effects</a> · <a href="${REPO}">GitHub</a></nav>
<h1>Free game sound effects, sorted by what happens in the game</h1>
<p>${count} MP3 files for ${names.length} game events, in four styles: ${Object.keys(styles).join(", ")}. All CC0, by <a href="https://kenney.nl">Kenney</a>: use them in commercial games without credit. We trimmed the silence, evened out the loudness and sorted them.</p>
<p class="more">${names.map((n) => `<a href="#${slug(n)}">${ABOUT[n][0]}</a>`).join(" · ")}</p>
<h2>Get a matching set in one go</h2>
<p>Connect the free server and tell your coding agent what happens in your game. It fetches every sound from one style.</p>
${pre(`claude mcp add --transport http game-sfx ${HOST}/mcp\ncodex mcp add game-sfx --url ${HOST}/mcp`)}
${rows.map(([n, r]) => `<h2 id="${slug(n)}">${ABOUT[n][0]}</h2>
<p>${ABOUT[n][1]}</p>
<div class="takes">${r.map((t) => `<div><button data-src="/sounds/${t.id}.mp3">${cap(t.s)} ${t.i}</button><a href="/sounds/${t.id}.mp3" download="${t.s}-${n}-${t.i}.mp3" aria-label="Download ${t.s} ${ABOUT[n][0].toLowerCase()} ${t.i}">MP3</a><small>${t.seconds} s</small></div>`).join("")}</div>`).join("\n")}
<footer>Not affiliated with Kenney. Sorted by Anvol, Inc., December 22, 2026. <a href="/privacy">Privacy</a></footer>
</main>
<script>
const player = new Audio(); let on;
player.onended = () => on?.classList.remove("on");
document.addEventListener("click", (e) => { const b = e.target.closest("[data-src]"); if (!b) return; on?.classList.remove("on"); on = b; b.classList.add("on"); player.src = b.dataset.src; player.play(); });
</script>
</html>
`);
const home = readFileSync("public/index.html", "utf8");
writeFileSync("public/index.html", home.replace(/<!-- links -->[\s\S]*?<!-- \/links -->/, `<!-- links -->
<h2>Download</h2>
<p><a href="/sounds-list">Every sound sorted by game event, with MP3 links</a></p>
<!-- /links -->`));
writeFileSync("public/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${["/", "/sounds-list"].map((p) => `<url><loc>${HOST}${p}</loc></url>`).join("\n")}\n</urlset>\n`);
writeFileSync("public/robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${HOST}/sitemap.xml\n`);
writeFileSync("public/llms.txt", `# Game Sound Effects

> 606 free CC0 sound effects for games by Kenney, trimmed and leveled, sorted by what happens in the game and by style.

MCP server (streamable HTTP, no key): ${HOST}/mcp
Every file with its length: ${HOST}/index.json (files are at ${HOST}/sounds/<id>.mp3)

## Sounds
- [${title}](${HOST}/sounds-list): ${d}
`);
console.log(`${count} sounds listed`);
