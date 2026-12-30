// Writes the page with every game event, the sitemap and llms.txt into public/. Run with `npm run page`.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const { events, styles } = JSON.parse(readFileSync("events.json", "utf8")), index = JSON.parse(readFileSync("public/index.json", "utf8"));
const HOST = "https://anvolworks.com/games", REPO = "https://github.com/ChrisWu132/game-sfx";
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
  car_horn: ["Car horn", "One honk per near miss. A horn on every passing car gets old within a minute."],
  unlock: ["Unlock and keys", "Play it before the door opens, so the player hears why it opened."],
  thunder: ["Thunder", "Flash first, then wait half a second or more. The longer the gap, the farther away the storm feels."],
  rain: ["Rain", "Crossfade the end into the start to loop it. Lower it when the player goes indoors."],
  wind: ["Wind", "Keep it low under everything else and let the volume drift, or it reads as noise."],
  water_flow: ["River and running water", "Attach it to the water and fade by distance, so the player can find the river by ear."],
  ocean_wave: ["Ocean waves", "Trigger single waves at uneven gaps instead of looping one."],
  splash: ["Splash", "Match the size: quiet for a pebble, full volume for a dive."],
  pour: ["Pouring", "Stop it when the glass is full, not when the file ends."],
  bubbles: ["Bubbles", "Good for potions, swamps and air meters. Vary the pitch on each bubble."],
  swim: ["Swimming", "One stroke per animation cycle. Muffle the rest of the mix while the head is under water."],
  campfire: ["Campfire", "Loop it with a crossfade and let it get louder as the player walks closer."],
  bell: ["Bell", "Let it ring out. Cutting the tail makes it sound like a pan."],
  ding: ["Ding", "One clean note for a finished order, a timer or an elevator. It cuts through music, so keep it quiet."],
  slap: ["Slap", "Dough on a table, a pat on the back, a cartoon smack. Dry and short."],
  sprinkle: ["Sprinkle", "Salt, sugar or sand. Three seconds long; stop it when the player stops shaking."],
  drill: ["Drill", "For building and repair games. Hold it with the button and cut it when the player lets go."],
  wrench: ["Wrench", "The clicks of a ratchet. Good for tightening, winding and winches."],
  lever: ["Lever", "A heavy switch. Use the first take for on and the second for off."],
  wing_flap: ["Wing flap", "For birds, bats and dragons. Pitch it down for something bigger."],
  spray: ["Spray", "Short bursts of air: paint, perfume, cleaning."],
  spring: ["Spring", "For jump pads and cartoon bounces. Raise the pitch for small ones."],
  airplane: ["Airplane", "A propeller engine. Raise the pitch a little with speed."],
  typewriter: ["Typewriter", "One key per file. Change the take for every letter of your dialog text."],
  typing: ["Keyboard typing", "Five seconds of steady typing. Start and stop it with the text on screen."],
  scissors: ["Scissors", "One snip each. Rotate the takes for a haircut."],
  hiss: ["Steam hiss", "For pipes, valves, doors on spaceships and traps that are about to fire."],
  crow: ["Crow", "One caw is enough to make a graveyard. Leave long gaps."],
  pencil: ["Pencil", "The first take writes, the second erases."],
  breath: ["Breath", "For low stamina or hiding. Quiet, and close to the player."],
  drum: ["Drum", "Single hits. Space them out for a march, or play one for each menu step."],
  drumroll: ["Drum roll", "Builds for a second and a half and ends on a hit. Show the prize on the hit."],
  clap: ["Clap", "A single pair of hands. For a crowd, use applause."],
  whip: ["Whip", "The crack comes at the end, so start it before the contact frame."],
  bicycle_bell: ["Bicycle bell", "Short and friendly. Works for deliveries and shop doors too."],
  bicycle_horn: ["Rubber horn", "A joke sound. It stops being funny after the third time, so use it rarely."],
  doorbell: ["Doorbell", "Give the player a second to react before anyone appears."],
  chime: ["Chime", "For a perfect hit, a bonus or an order that is ready. Raise the pitch as the streak grows."],
  phone_ring: ["Phone", "Repeat it with a gap of about two seconds, and stop it the moment the call is answered."],
  chain: ["Chains", "Fits gates, prisoners and hooks. Tie it to movement, not to a loop."],
  clang: ["Metal clang", "For dropped metal, grates and blocked swings. Keep it rare, since it cuts through everything."],
  hammer: ["Hammer", "Play it when the hammer lands, and rotate the takes. Building games repeat this for hours."],
  wood_chop: ["Chopping wood", "Rotate the takes for each blow, and save a bigger sound for the tree coming down."],
  twig_snap: ["Twig snap", "A quiet warning in stealth games. It tells the player they were heard."],
  sawing: ["Sawing", "Match the stroke of the animation and stop on the stroke, not in the middle."],
  chop_food: ["Chopping food", "Fast repeats need small pitch changes, or it sounds like a sewing machine."],
  cooking: ["Cooking", "Loop it while the pot is on. Raise the volume as the food gets close to burning."],
  frying_sizzle: ["Frying and sizzling", "Start it when the food touches the pan and keep it going while it cooks. Fade it out when the food is lifted, or it sounds burnt."],
  porcelain: ["Plates and porcelain", "For a plate put down, stacked or cleared. Play it on contact, and rotate the takes in a busy kitchen."],
  dishes: ["Dishes and cutlery", "A few random clinks make a restaurant feel busy."],
  eat: ["Eating", "One crunch per bite. Three bites are enough for a whole apple."],
  drink: ["Drinking", "Use it for potions, just before the healing sound."],
  paper: ["Paper", "For notes, maps and quests. Keep it soft, because it plays while people read."],
  page_turn: ["Page turn", "For books, menus and mail. Play it with the first frame of the turn."],
  leaves: ["Leaves", "For bushes and crops the player walks through. Skip it when nothing moves."],
  plastic: ["Plastic", "For bags, bottles and packaging. Light and dry, so it fits small pickups."],
  zipper: ["Zipper", "For opening a backpack. It is long, so cut it short if the bag opens fast."],
  reload: ["Reload", "Line the last click up with the moment the player can shoot again."],
  gunshot: ["Gunshot", "Lower everything else for a tenth of a second and each shot feels stronger."],
  turret: ["Machine gun and turret", "Loop while the trigger is held, then let the last shot ring out."],
  arrow: ["Arrow", "The pass-by belongs to a near miss. Use another sound for the hit."],
  whoosh: ["Whoosh", "For swings, dashes and throws. Start it a little before the movement is at full speed."],
  ground_slam: ["Ground slam", "Pair it with a short camera shake. Without the shake it sounds like a door."],
  car_start: ["Car starting", "Fade into the engine loop before this one ends."],
  car_crash: ["Car crash", "We layered metal and glass recordings for this one. Cut the engine at the same moment."],
  siren: ["Siren", "Fade it in from far away and pan it as it passes."],
  alarm: ["Alarm", "Two or three rounds, then drop the volume. Nobody can think through a full-volume alarm."],
  helicopter: ["Helicopter", "Loop it with a crossfade and fade by distance."],
  steam_whistle: ["Train whistle", "Once on arrival and once on departure is plenty."],
  toilet_flush: ["Toilet flush", "Players will press this button on purpose. Do not let it stack."],
  heartbeat: ["Heartbeat", "For low health. Speed it up as health drops, and stop it right after healing."],
  clock_tick: ["Clock ticking", "For the last ten seconds of a timer. Starting earlier only makes people tense."],
  bird: ["Birds", "Play single calls at random gaps from different sides."],
  seagull: ["Seagulls", "Two or three calls are enough to say harbor."],
  crickets: ["Crickets", "Says night faster than any lighting. Fade it out when someone walks close."],
  forest: ["Forest", "A bed to put under single bird calls. Crossfade it to loop."],
  frog: ["Frogs", "Alternate two takes from two sides and you have a pond."],
  dog: ["Dog", "Bark twice, then pause. Real dogs do not bark on a beat."],
  cat: ["Cat", "One meow when the player interacts with it. Leave it alone otherwise."],
  sheep: ["Sheep", "Change the pitch a little for each animal and a flock sounds real."],
  cow: ["Cow", "Low and slow. Give each cow a long random wait."],
  horse: ["Horse", "A whinny for mounting up or getting scared."],
  roar: ["Roar", "Play it before the monster attacks, so the player gets a fair warning."],
  zombie: ["Zombie", "Use quiet groans for wandering ones and keep the loud takes for when they notice you."],
  scream: ["Scream", "Once per scene. The second one is already less scary."],
  laugh: ["Evil laugh", "For a villain entrance or a lost round."],
  crowd: ["Crowd", "Loop it low for markets and streets."],
  applause: ["Applause", "Start it slightly after the win, the way real people react."],
  squish: ["Squish and splat", "For slime, mud and stomped enemies. Rotate the takes."],
  pop: ["Pop", "For bubbles, balloons and friendly taps. Raise the pitch with each one in a chain."],
  portal: ["Portal", "One sound going in and a reversed one coming out."],
  magic: ["Magic", "Bright takes for healing and blessings. Give fire and ice their own sounds."],
  ice: ["Ice spell", "For freezing and shattering. Slow the enemy in the same frame."],
  electric: ["Electric", "Loop it for a live wire, or cut a short piece for a zap."],
  dig: ["Digging", "One per shovel stroke, on the frame where the blade enters the ground."],
  camera: ["Camera", "Pair it with a short white flash and freeze the picture."],
  creak: ["Creak", "Old floors and doors. Use it where the player tries to be quiet."],
  cloth: ["Cloth", "For capes, bags and changing clothes. Soft enough to play often."],
  glitch: ["Glitch", "For broken screens and hacked enemies. Cut the music for a moment with it."],
  cash: ["Cash register", "For a sale or a purchase. Use a coin sound for small amounts."],
  owl: ["Owl", "Two hoots and a long silence say midnight. Do not loop it."],
  rooster: ["Rooster", "Play it once at sunrise, so players learn that a new day has started."],
  chicken: ["Chicken", "Short clucks at random gaps. Change the pitch a little for each hen."],
  monkey: ["Monkey", "Howler monkeys, recorded in the wild in Costa Rica: a long low howl for a jungle, not the chatter of a small monkey."],
  wolf_howl: ["Wolf howl", "A warning that the night is not safe. Play it from far away before any wolf is on screen."],
  duck: ["Duck", "The first take is a single quack for a click. The others are ducks talking on a pond."],
  pig: ["Pig", "Grunts for walking around, the longer takes for feeding time."],
  bee: ["Bee", "Turn the volume up and down with the distance, and pan it as the bee flies past. The last take is a whole hive."],
  generator: ["Generator", "Loop it with a crossfade and fade by distance. When it stops, let the lights go out in the same frame."],
  firework: ["Firework", "Show the burst first and let the bang follow a moment later. Rotate the takes for a finale."],
  trumpet: ["Trumpet fanfare", "For a king, a prize or a new rank. The second take is a lone trumpet, the others a brass section."],
  tire_skid: ["Tire skid", "Start it when the wheels lose grip, not when the brake is pressed, and cut it when they grip again."],
  casing: ["Shell casing", "Play it about half a second after the shot, when the casing reaches the floor. Keep it quiet."],
  sting: ["Horror sting", "One hit on the frame the monster appears. Silence before it makes it twice as loud."],
  snore: ["Snoring", "For a sleeping guard. When it stops, the player should worry."],
  burp: ["Burp", "After a potion or a meal. Funny once, so do not play it every time."],
  gasp: ["Gasp", "For a surprise, or the first breath after coming up from under water."],
  fridge: ["Refrigerator hum", "Loop it low in a kitchen or a shop. Players notice it only when it stops."],
  tambourine: ["Tambourine", "Single hits for a beat or a menu step. The last take is a long shake."],
  gavel: ["Gavel", "For a verdict or a sold item. Stamp the text on screen with the first knock."],
  gate: ["Metal gate", "The second take closes and the third opens. Slow the animation down to match the creak."],
  lighter: ["Lighter", "Show the flame on the second click, not the first. A lighter that fails once feels real."],
  drip: ["Water drip", "For caves, cellars and leaky taps. Uneven gaps sound wetter than a steady beat."],
  matchstick: ["Match strike", "Light the scene when the flame flares up, a moment after the scratch."],
  traffic: ["Traffic", "A bed for a city street. Loop it with a crossfade and add single horns on top."],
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
const title = `${count} free game sound effects sorted by game event`, d = `Play and download CC0 sound effects for games: jump, coin, hit, game over, rain, thunder, bell, UI clicks. With a note on when to play each one.`;
writeFileSync("public/sounds-list.html", `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="/games/icon.png">
<link rel="canonical" href="${HOST}/sounds-list">
<title>${title}</title>
<meta name="description" content="${d}">
<style>${CSS}</style>
<main>
<nav><a href="/">Video sounds</a> · <a href="/games/">Game sounds</a> · <a href="/3d-models/">3D models</a> · <a href="${REPO}">GitHub</a></nav>
<h1>Free game sound effects, sorted by what happens in the game</h1>
<p>${count} MP3 files for ${names.length} game events, in four styles: ${Object.keys(styles).join(", ")}. All CC0, by <a href="https://kenney.nl">Kenney</a> and the authors on <a href="https://opengameart.org">OpenGameArt</a> and Freesound (<a href="${REPO}/blob/main/more-sounds.json">sources</a>): use them in commercial games without credit. We trimmed the silence, evened out the loudness and sorted them.</p>
<p class="more">${names.map((n) => `<a href="#${slug(n)}">${ABOUT[n][0]}</a>`).join(" · ")}</p>
<h2>Get the sounds for your game in one go</h2>
<p>Connect the free server and tell your coding agent what happens in your game. It fetches the sounds in the style you pick. When that style has no version of a sound, it uses another style and says so.</p>
${pre(`claude mcp add --transport http game-sfx ${HOST}/mcp\ncodex mcp add game-sfx --url ${HOST}/mcp`)}
<p>When your web game is done, <a href="/game-link">get a link your friends can play</a>. It is free for 7 days, and they join the top 10 board without an account.</p>
${rows.map(([n, r]) => `<h2 id="${slug(n)}">${ABOUT[n][0]}</h2>
<p>${ABOUT[n][1]}</p>
<div class="takes">${r.map((t) => `<div><button data-src="/games/sounds/${t.id}.mp3">${cap(t.s)} ${t.i}</button><a href="/games/sounds/${t.id}.mp3" download="${t.s}-${n}-${t.i}.mp3" aria-label="Download ${t.s} ${ABOUT[n][0].toLowerCase()} ${t.i}">MP3</a><small>${t.seconds} s</small></div>`).join("")}</div>`).join("\n")}
<footer>Not affiliated with Kenney or OpenGameArt. Sorted by Anvol, Inc., December 28, 2026. <a href="https://anvolworks.com/products">All products</a> · <a href="/games/privacy">Privacy</a> · <a href="mailto:chris@anvol.dev">chris@anvol.dev</a></footer>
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
<p><a href="/games/sounds-list">Every sound sorted by game event, with MP3 links</a></p>
<!-- /links -->`));
writeFileSync("public/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${["/", "/sounds-list"].map((p) => `<url><loc>${HOST}${p}</loc></url>`).join("\n")}\n</urlset>\n`);
writeFileSync("public/llms.txt", `# Game Sound Effects

> ${index.length} free CC0 sound effects for games by Kenney, OpenGameArt and Freesound authors, trimmed and leveled, sorted by what happens in the game and by style.

MCP server (streamable HTTP, no key; signing in by email is only for more than three real recordings in one answer): ${HOST}/mcp
Every file with its length: ${HOST}/index.json (files are at ${HOST}/sounds/<id>.mp3)

## Sounds
- [${title}](${HOST}/sounds-list): ${d}
`);
console.log(`${count} sounds listed`);
