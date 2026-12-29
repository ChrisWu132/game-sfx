// A Sounds button inside your web game, for you, the person making it. Press it to hear each sound, set its volume and swap it while you play.
// <script src="sounds/picker.js" data-set="style=retro&want=jump,coin"></script>   before the game's own scripts
// It shows only when the page is opened from a file or from localhost, never on a published site, and asks the network for nothing until you press it
// or have picked a sound. It sends anvolworks.com the event names in data-set and which kind of button was pressed. To remove it, delete the line above.
// Besides the free takes it lists real recordings from the paid full library, marked "Real". Share copies a message for your agent that puts the game online at anvolworks.com/game-link.
// https://anvolworks.com/games/
(() => {
  const tag = document.currentScript, set = tag?.dataset.set || "", host = location.hostname;
  if (!set || !(location.protocol === "file:" || /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|.+\.(local|localhost))$/.test(host))) return;
  const API = tag.dataset.api || "https://anvolworks.com/games", KEY = "anvol-sounds:" + set;
  const mark = (u8) => { let h = 2166136261; for (let i = 0; i < u8.length; i++) h = Math.imul(h ^ u8[i], 16777619); return `${u8.length}:${h >>> 0}`; };
  const stem = (u) => decodeURIComponent(String(u).split(/[?#]/)[0].split("/").pop()).replace(/\.\w+$/, "").toLowerCase();
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };

  // --- The game's own sounds: remember which file each one came from, and hand out the picked one instead.
  const Base = window.BaseAudioContext, decode = Base?.prototype.decodeAudioData, from = new WeakMap(), used = new Set(), swaps = new Map(), loud = new Map(), scaled = new WeakMap(), looping = new Set(), files = {};
  const bytes = (u) => (files[u] ||= fetch(u).then((r) => { if (!r.ok) throw r.status; return r.arrayBuffer(); }).catch((e) => { delete files[u]; throw e; }));
  let own; const ctx = () => (own ||= new (window.AudioContext || window.webkitAudioContext)());
  const quiet = () => new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100), buffer = async (u) => decode.call(quiet(), (await bytes(u)).slice(0));
  // The same sound, louder or softer.
  const at = (b, v) => { if (!b || v === undefined || v === 1) return b; const old = scaled.get(b); if (old?.v === v) return old.b; const n = new AudioBuffer({ length: b.length, numberOfChannels: b.numberOfChannels, sampleRate: b.sampleRate }); for (let c = 0; c < b.numberOfChannels; c++) n.copyToChannel(b.getChannelData(c).map((x) => Math.max(-1, Math.min(1, x * v))), c); scaled.set(b, { v, b: n }); return n; };
  if (decode) {
    Base.prototype.decodeAudioData = function (data, ok, bad) {
      let id; try { id = mark(new Uint8Array(data)); used.add(id); } catch {}
      const note = (b) => { if (id && b) from.set(b, id); return b; };
      return decode.call(this, data, ok && ((b) => ok(note(b))), bad)?.then(note);
    };
    const P = window.AudioBufferSourceNode.prototype, B = Object.getOwnPropertyDescriptor(P, "buffer"), start = Object.getOwnPropertyDescriptor(P, "start") ? P : Object.getPrototypeOf(P), go = start.start, asked = new WeakMap();
    Object.defineProperty(P, "buffer", { ...B, set(b) { const id = b && from.get(b); if (id) asked.set(this, id); B.set.call(this, id ? at(swaps.get(id)?.buffer || b, loud.get(id)) : b); } });
    P.start = function (...a) { const id = asked.get(this); if (id && this.loop) looping.add(id); return go.apply(this, a); };
  }
  const play = HTMLMediaElement.prototype.play, first = new WeakMap(), level = new WeakMap();
  const idOf = (src) => { if (!src.startsWith("data:")) return "name:" + stem(src); try { return mark(Uint8Array.from(atob(src.slice(src.indexOf(",") + 1)), (c) => c.charCodeAt(0))); } catch { return ""; } };
  HTMLMediaElement.prototype.play = function () {
    const src = this.currentSrc || this.src || "", was = first.get(this), id = was && src === was.now ? was.id : idOf(src);
    if (id) { const l = level.get(this), own = l && this.volume === l.set ? l.own : this.volume, v = Math.min(1, own * (loud.get(id) ?? 1)); if (v !== this.volume) this.volume = v; level.set(this, { own, set: this.volume }); used.add(id); if (this.loop) looping.add(id); const s = swaps.get(id), url = s ? s.url : was && src === was.now ? was.src : null; if (url && url !== src) { first.set(this, { id, src: was && src === was.now ? was.src : src, now: url }); this.src = url; } }
    return play.call(this);
  };
  // Swapped only once the file is here, so a sound that does not load leaves the game as it was.
  async function swap(ids, url) { if (!url) return ids.forEach((i) => swaps.delete(i)); const b = await bytes(url), s = { url: URL.createObjectURL(new Blob([b], { type: "audio/mpeg" })), buffer: decode ? await buffer(url) : null }; ids.forEach((i) => swaps.set(i, s)); }
  const setLoud = (ids, v) => ids.forEach((i) => (v === undefined || v === 1 ? loud.delete(i) : loud.set(i, v)));
  for (const p of Object.values(saved)) if (p.ids?.length) { setLoud(p.ids, p.loud); if (p.url) swap(p.ids, p.url).catch(() => {}); }

  // --- The panel
  const css = `:host{all:initial}*{box-sizing:border-box}.root{font:15px/1.4 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:#25221c}button,a,input{font:inherit;color:inherit}button{cursor:pointer}
button:focus-visible,a:focus-visible,input:focus-visible{outline:2px solid #a33a2a;outline-offset:2px}
.open{position:fixed;left:12px;bottom:12px;z-index:2147483646;display:flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border:0;border-radius:10px;background:#25221c;color:#fcfaf5;font-weight:500;box-shadow:0 0 0 1px rgba(252,250,245,.35)}.open svg{width:14px;height:14px;fill:#f2c14e}
.panel{position:fixed;right:0;top:0;bottom:0;z-index:2147483647;width:min(400px,100vw);background:#f4f1ea;border-left:1px solid rgba(37,34,28,.2);display:flex;flex-direction:column}.panel[hidden],.open[hidden]{display:none}
@media(max-width:560px){.panel{top:auto;left:0;height:70vh;border-left:0;border-top:1px solid rgba(37,34,28,.2)}}
.head{padding:16px 20px 12px;display:grid;grid-template-columns:1fr auto;gap:4px 12px;align-items:start}.head b{font-size:19px;font-weight:600}.head p{grid-column:1/3;margin:0;color:#5d564a}.head .bad{color:#8a2f21}.bad:empty{display:none}.close{width:44px;height:44px;margin:-10px -12px 0 0;border:0;background:none;font-size:22px;line-height:1;border-radius:8px}
.list{flex:1;overflow:auto;overscroll-behavior:contain;margin:0;padding:0 20px;list-style:none;border-top:1px solid rgba(37,34,28,.12)}.list li{padding:14px 0;border-bottom:1px solid rgba(37,34,28,.12)}.name{font-weight:600;overflow-wrap:anywhere}.line{display:flex;justify-content:space-between;align-items:center;gap:12px}.vol{display:flex;align-items:center;gap:8px;font-size:14px;color:#5d564a;font-variant-numeric:tabular-nums}.vol input{width:104px;height:32px;margin:0;accent-color:#25221c;cursor:pointer}.about{display:block;color:#5d564a;font-size:14px;overflow-wrap:anywhere}
.takes{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.takes button{min-width:44px;min-height:44px;padding:0 12px;border:1px solid rgba(37,34,28,.22);border-radius:8px;background:#fcfaf5;font-variant-numeric:tabular-nums}.takes button:hover{border-color:#25221c}.takes .real{border-style:dashed;border-color:#a33a2a;color:#8a2f21}.takes [aria-pressed=true]{background:#25221c;border-color:#25221c;color:#fcfaf5}.takes .real[aria-pressed=true]{background:#a33a2a;border-color:#a33a2a;color:#fcfaf5}
.foot{padding:14px 20px 18px;border-top:1px solid rgba(37,34,28,.2);background:#fcfaf5;display:grid;gap:10px}.foot:empty{display:none}.two{display:flex;gap:8px}.foot details summary{cursor:pointer;min-height:32px;display:flex;align-items:center;text-decoration:underline;text-underline-offset:3px;list-style:none}.foot summary::-webkit-details-marker{display:none}.share{display:grid;gap:8px}.share a{padding:4px 0}.foot p{margin:0}.go{display:flex;align-items:center;justify-content:center;min-height:44px;padding:0 16px;border:0;border-radius:8px;background:#a33a2a;color:#fcfaf5;font-weight:500;text-decoration:none;width:100%}.plain{background:none;box-shadow:inset 0 0 0 1px rgba(37,34,28,.3);color:#25221c}.small{font-size:13px;color:#5d564a}.code{display:flex;gap:8px}.code input{flex:1;min-width:0;min-height:44px;padding:0 12px;border:1px solid rgba(37,34,28,.3);border-radius:8px;background:#fff}.code button{width:auto}`;
  const el = (name, props = {}, ...kids) => { const n = Object.assign(document.createElement(name), props); n.append(...kids.filter(Boolean)); return n; };
  const count = (what) => { count[what] || fetch(`${API}/picker`, { method: "POST", body: JSON.stringify({ step: what }) }).catch(() => {}); count[what] = 1; };
  const copy = (b, text, what) => navigator.clipboard.writeText(text).then(() => { b.textContent = "Copied. Paste it to your agent"; count(what); }, () => { b.textContent = "Could not copy"; });
  const LINK = "https://anvolworks.com/game-link", ONLINE = `Put this game online so my friends can play it, with a top 10 board. Use ${LINK} (no account, free for 7 days).
1. Where a round ends, call window.gameLink?.score(points) once. The page around the game asks for the name and shows the board.
2. One .html file: curl -sS --data-binary @game.html '${LINK}/upload?from=picker'
   A folder with index.html: (cd FOLDER && tar -czf - --format=ustar --exclude='.?*' --exclude=node_modules *) | curl -sS --data-binary @- '${LINK}/upload?from=picker'
3. Give me the link for my friends and my private page.`;
  let data, code = "", hearing;
  async function hear(url, v = 1) { const c = ctx(); c.resume(); const b = await buffer(url); try { hearing?.stop(); } catch {} const s = (hearing = c.createBufferSource()); const g = c.createGain(); g.gain.value = v; s.buffer = b; s.connect(g).connect(c.destination); s.start(0, 0, 6); }
  const label = (s) => { const t = s.event.replace(/_/g, " "); return t[0].toUpperCase() + t.slice(1); };

  function build() {
    const box = el("div"), root = box.attachShadow({ mode: "open" }), wrap = el("div", { className: "root" });
    const open = el("button", { className: "open", type: "button", innerHTML: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M1 5h3l4-4v12L4 9H1zM10 4.500h1.500v5H10zM12.500 2.500H14v9h-1.500z"/></svg>Sounds \u00b7 Share' });
    const list = el("ul", { className: "list" }), foot = el("div", { className: "foot" }), about = el("p", { textContent: "Loading" }), alert = el("p", { className: "bad", role: "alert" }), close = el("button", { className: "close", type: "button", textContent: "\u00d7", ariaLabel: "Close" });
    const panel = el("section", { className: "panel", hidden: true, ariaLabel: "Sounds in this game" }, el("div", { className: "head" }, el("b", { textContent: "Sounds in this game" }), close, about, alert), list, foot);
    root.append(el("style", { textContent: css }), wrap); wrap.append(open, panel);
    // Typing and clicking here must not steer the game.
    for (const e of ["keydown", "keyup", "keypress", "pointerdown", "pointerup", "mousedown", "mouseup", "click", "touchstart", "touchend", "wheel"]) box.addEventListener(e, (x) => x.stopPropagation());
    close.onclick = () => { panel.hidden = true; open.hidden = false; open.focus(); };
    open.onclick = async () => { panel.hidden = false; open.hidden = true; close.focus(); if (!data) await load().then(show, () => { about.textContent = "The list did not load. Check your connection, then close and press Sounds again."; }); };

    async function load() {
      const r = await fetch(`${API}/picker`, { method: "POST", body: JSON.stringify({ set, ...(code && { unlock: code }) }) }); if (!r.ok) throw r.status;
      const d = await r.json(); if (d.wrong_code) return "wrong"; data = d;
      // Which of the game's files is which event: same bytes as one of our takes, or the same file name.
      await Promise.all(data.sounds.map(async (s) => { const own = await Promise.all(s.takes.map((u) => bytes(u).then((b) => mark(new Uint8Array(b)), () => ""))), n = stem(s.file); s.ids = [...own.filter(Boolean), "name:" + n, ...[1, 2, 3, 4, 5].flatMap((i) => ["", "_", "-"].map((x) => `name:${n}${x}${i}`))]; s.now = own.findIndex((i) => used.has(i)); }));
      for (const s of data.sounds) { const p = saved[s.event]; if (p?.real && data.open) { const t = s.real?.find((x) => x.id === p.real); if (t) await pick(s, t.url, t, true); } }
    }
    async function pick(s, url, real, silent) {
      try { await swap(s.ids, url); } catch { if (!silent) alert.textContent = "That sound did not load. Check your connection and try again."; return; }
      alert.textContent = ""; if (!silent) { hear(url, saved[s.event]?.loud).catch(() => {}); count(real ? "real" : "swap"); }
      saved[s.event] = { ...(saved[s.event]?.loud && { loud: saved[s.event].loud }), url, ids: s.ids, ...(real && { real: real.id, title: real.title, name: s.real_name }) }; keep();
    }
    function volume(s, v) {
      const p = saved[s.event] || {}; p.ids = s.ids; if (v === 1) delete p.loud; else p.loud = v; if (p.url || p.loud !== undefined) saved[s.event] = p; else delete saved[s.event];
      keep(); setLoud(s.ids, v); count("loud"); hear(p.url || s.takes[Math.max(0, s.now)] || s.real[0].listen, v).catch(() => {}); show();
    }
    function show() {
      about.textContent = `Press a number to hear it, or set the volume. The game uses it from then on.${data.sounds.some((s) => s.real) ? " Real: a recording from our full library." : ""}`; const at = list.scrollTop;
      list.replaceChildren(...data.sounds.map((s) => {
        const p = saved[s.event], free = p?.url ? s.takes.indexOf(p.url) : Math.max(0, s.now), chip = (text, on, cls, name, act) => el("button", { type: "button", textContent: text, className: cls, ariaPressed: String(on), ariaLabel: `${label(s)}, ${name}`, onclick: async () => { await act(); show(); [...list.querySelectorAll("button")].find((b) => b.ariaLabel === `${label(s)}, ${name}`)?.focus(); } });
        const chips = [...s.takes.map((u, i) => chip(String(i + 1), i === free && !p?.real, "", `take ${i + 1}`, () => pick(s, u))), ...(s.real || []).map((t, i) => chip(`Real ${i + 1}`, p?.real === t.id, "real", `real recording ${i + 1}: ${t.title}`, () => pick(s, t.url || t.listen, t)))];
        const what = p?.real ? `${p.title}${data.open ? "" : ", rough copy"}` : s.title || (!s.takes.length ? "Only in the full library" : ""), loop = p && s.ids.some((i) => looping.has(i)) ? "Repeats in the game: restart the game to hear it there" : "";
        return el("li", {}, el("div", { className: "line" }, el("span", { className: "name", textContent: label(s) }), el("label", { className: "vol" }, el("output", { textContent: `${Math.round((p?.loud ?? 1) * 100)}%` }), Object.assign(el("input", { type: "range", min: 0, max: 2, step: .1, ariaLabel: `${label(s)}, volume` }), { value: p?.loud ?? 1, oninput: (e) => { e.target.previousSibling.textContent = `${Math.round(e.target.value * 100)}%`; }, onchange: (e) => { volume(s, +e.target.value); [...list.querySelectorAll("input")].find((b) => b.ariaLabel === `${label(s)}, volume`)?.focus(); } }))), ...[what, loop].filter(Boolean).map((t) => el("small", { className: "about", textContent: t })), el("div", { className: "takes" }, ...chips));
      })); list.scrollTop = at;
      const picks = data.sounds.filter((s) => saved[s.event]), real = data.open ? [] : picks.filter((s) => saved[s.event].real), sure = picks.filter((s) => !real.includes(s)), parts = [];
      if (real.length) {
        const wrong = el("p", { className: "small", role: "alert" }), field = el("input", { placeholder: "GS-", ariaLabel: "Your code", autocomplete: "off", spellcheck: false });
        parts.push(el("p", { textContent: `${real.length === 1 ? "One real recording is" : real.length + " real recordings are"} in your game as ${real.length === 1 ? "a rough copy" : "rough copies"}. The full library has the clean files, 627 kinds in all, for this game and the next ones.` }),
          el("a", { className: "go", href: data.buy, target: "_blank", rel: "noopener", textContent: `Get the clean files, ${data.price}`, onclick: () => count("pay") }),
          el("p", { className: "small", textContent: "Your code comes right after paying. Money back within 14 days if it does not work in your game: chris@anvol.dev" }),
          el("details", { className: "small", open: !!code }, el("summary", { textContent: "I have a code" }), el("form", { className: "code", onsubmit: async (e) => { e.preventDefault(); code = field.value.trim(); if (!code) return; wrong.textContent = "Checking"; try { if (await load() === "wrong") { code = ""; wrong.textContent = "That code is not valid. Copy it again from the page you got after paying."; } else { count("code"); show(); } } catch { wrong.textContent = "Could not check the code. Try again."; } } }, field, el("button", { className: "go plain", textContent: "Use my code" })), wrong));
      }
      const two = el("div", { className: "two" }); if (picks.length) parts.push(two);
      if (sure.length) two.append(el("button", { type: "button", className: "go plain", textContent: "Copy for my agent", onclick: (e) => copy(e.currentTarget, `Change these sounds in my game. Where there is a link, download that file and use it in place of the one there now:\n${sure.map((s) => { const p = saved[s.event]; return `- ${s.event}: ${[p.url, p.loud !== undefined && `play it at ${Math.round(p.loud * 100)}% of its volume now`].filter(Boolean).join(" , ")}`; }).join("\n")}\nIf the game keeps its sounds in a packed copy, rebuild that too.`, "copy") }));
      if (picks.length) two.append(el("button", { type: "button", className: "go plain", textContent: "Undo all", onclick: () => { for (const s of picks) { swap(s.ids, null); setLoud(s.ids); } saved = {}; keep(); show(); } }));
      const share = el("div", { className: "share" }, el("p", {}, el("b", { textContent: "Game ready? " }), "Friends can play it from a link and get on a top 10 board, no account needed. Free for 7 days, $9 once keeps it a year."),
        el("button", { type: "button", className: real.length ? "go plain" : "go", textContent: "Copy: put my game online", onclick: (e) => copy(e.currentTarget, ONLINE, "share") }), el("a", { href: "https://anvolworks.com/game-link?from=picker", target: "_blank", rel: "noopener", className: "small", textContent: "See what friends get" }));
      foot.replaceChildren(...parts, ...(real.length ? [] : [share]));
    }
    document.body.append(box);
  }
  document.body ? build() : addEventListener("DOMContentLoaded", build);
})();
