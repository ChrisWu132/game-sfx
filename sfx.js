// Plays game sounds with one script tag, also where links to other sites are blocked (Claude chats and artifacts allow npm files).
// <script src="https://cdn.jsdelivr.net/npm/game-sound-effects@0.2/sfx.js" data-sounds="jump=digital-audio/phaseJump1 coin=rpg-audio/handleCoins,rpg-audio/handleCoins2"></script>
// Then, in the game: sfx("jump"), sfx("coin", 0.5). Several ids for one name take turns.
(() => {
  const tag = document.currentScript, base = tag.src.replace(/[^/]*$/, "");
  const names = Object.fromEntries((tag.dataset.sounds || "").trim().split(/\s+/).filter(Boolean).map((x) => { const [n, ids] = x.split("="); return [n, (ids || "").split(",")]; }));
  const data = (globalThis.gameSounds ||= {}), ready = {}, turn = {};
  const file = (id) => new Promise((done, fail) => {
    if (data[id]) return done(data[id]);
    const s = document.createElement("script");
    s.src = `${base}js/${id}.js`; s.onload = () => done(data[id]); s.onerror = () => fail(new Error("No sound called " + id));
    document.head.append(s);
  });
  const files = Object.fromEntries(Object.entries(names).map(([n, ids]) => [n, Promise.all(ids.map(file))]));
  for (const n in files) files[n].catch((e) => console.warn(e.message));
  let ctx;
  const load = (b) => ctx.decodeAudioData(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer);
  // Browsers stay silent until the first click or key press, so call sfx() from the game, not on load.
  const start = () => { if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); for (const n in files) (ready[n] = files[n].then((all) => Promise.all(all.map(load)))).catch(() => {}); } if (ctx.state === "suspended") ctx.resume(); };
  for (const e of ["pointerdown", "keydown"]) addEventListener(e, start, true);
  globalThis.sfx = async (name, volume = 0.6) => {
    if (!names[name]) return console.warn("No sound called " + name);
    start(); const all = await ready[name], src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = all[turn[name] = ((turn[name] ?? -1) + 1) % all.length]; gain.gain.value = volume; src.connect(gain).connect(ctx.destination); src.start();
  };
})();
