// Free files next to the paid pack's, for the pack offer on / and /set. pack-sample/ holds seven files copied unchanged from the pack's sounds-web folder.
// A page can define quiet() to stop its own sounds when one of these starts.
(() => {
  const FREE = "/games/sounds/", PACK = "/games/pack-sample/", at = (dir, list) => list.map((f) => dir + f + ".mp3");
  const ROWS = [
    ["The same campfire, on repeat", "Each starts 5 seconds before its end, so you soon hear it start over. Both at the same volume.", [
      // The free file is 1 dB quieter; turned up so only the repeat differs.
      ["Free file", "fades out, then starts again", { loop: at(FREE, ["opengameart/campfire-1"]), gain: 1.12 }, [22, 27, 27, 25, 24, 24, 28, 28, 22, 24, 27, 24, 21, 22, 19, 24, 17, 22, 16, 19, 24, 19, 21, 19, 28, 19, 19, 21, 17, 19, 16, 22, 21, 21, 19, 17, 19, 16, 22, 24, 19, 17, 21, 14, 22, 22, 25, 24, 25, 22, 22, 28, 21, 22, 25, 21, 16, 14, 8, 3]],
      ["Pack", "runs on without a gap", { loop: at(PACK, ["campfire_01"]) }, [28, 22, 23, 26, 24, 22, 21, 21, 20, 18, 23, 18, 21, 22, 20, 16, 19, 20, 18, 17, 20, 20, 19, 17, 21, 24, 22, 28, 21, 22, 21, 19, 22, 26, 23, 23, 21, 20, 21, 20, 24, 21, 20, 20, 19, 20, 23, 20, 18, 18, 19, 17, 19, 21, 18, 20, 19, 21, 25, 21]]]],
    ["The same six sounds in a row", "Sword, glass, bell, lock, coin, pickup. A taller bar is a louder sound.", [
      ["Free files", "10 dB from quietest to loudest", { row: at(FREE, ["rpg-audio/knifeSlice", "impact-sounds/impactGlass_heavy_001", "opengameart/bell-1", "opengameart/unlock-1", "rpg-audio/handleCoins", "rpg-audio/handleSmallLeather"]) }, [27, 4, 26, 7, 11, 9]],
      ["Pack", "3 dB from quietest to loudest", { row: at(PACK, ["sword_01", "break_02", "bell_01", "unlock_01", "coin_01", "item_pickup_01"]) }, [16, 9, 16, 12, 14, 14]]]],
  ];
  const STEP = 1, files = {}; let ctx, stop = () => {};
  const load = (u) => (files[u] ||= fetch(u).then((r) => { if (!r.ok) throw r.status; return r.arrayBuffer(); }).then((b) => ctx.decodeAudioData(b)).catch((e) => { delete files[u]; throw e; }));
  async function play(b, { loop, row, gain = 1 }, bars, note, text) {
    let live = true, srcs = [];
    stop = () => { live = false; stop = () => {}; srcs.forEach((s) => s.stop()); b.setAttribute("aria-pressed", false); bars.forEach((r) => r.classList.remove("past")); };
    window.quiet?.(); b.setAttribute("aria-pressed", true); note.textContent = text;
    ctx ||= new AudioContext(); ctx.resume();
    try {
      const bufs = await Promise.all((loop || row).map(load)); if (!live) return;
      const out = ctx.createGain(), t0 = ctx.currentTime + .05, from = loop ? bufs[0].duration - 5 : 0; out.gain.value = gain; out.connect(ctx.destination);
      srcs = bufs.map((buf, i) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = !!loop; s.connect(out); s.start(t0 + i * STEP, from); return s; });
      if (row) srcs.at(-1).onended = () => live && stop();
      (function show() { if (!live) return; const t = Math.max(0, ctx.currentTime - t0), n = loop ? (from + t) % bufs[0].duration / bufs[0].duration * bars.length : t / STEP; bars.forEach((r, i) => r.classList.toggle("past", i <= n)); requestAnimationFrame(show); })();
    } catch { if (live) { stop(); note.textContent = "did not load, try again"; } }
  }
  document.head.insertAdjacentHTML("beforeend", `<style>#hear{display:grid;gap:28px}#hear>div{display:grid;gap:8px;align-content:start}
.hear{display:grid;grid-template-columns:16px minmax(0,1fr) minmax(0,38%);gap:14px;align-items:center;min-height:56px;padding:8px 16px;border:0;border-radius:10px;background:transparent;box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 25%,transparent);color:inherit;font:500 16px/1.3 "Instrument Sans",sans-serif;text-align:left;cursor:pointer}.hear:hover{background:color-mix(in srgb,currentColor 7%,transparent)}
.hear small{display:block;font-size:14px;font-weight:400;opacity:.8}.hear svg{width:100%;height:28px;fill:currentColor}.hear .icon{height:16px}.hear rect{opacity:.4}.hear .past{fill:var(--hot,var(--key));opacity:1}.hear .stop,.hear[aria-pressed=true] .go{display:none}.hear[aria-pressed=true] .stop{display:block}</style>`);
  for (const [title, about, pair] of ROWS) {
    const box = document.createElement("div"); box.innerHTML = `<h3>${title}</h3><p class="small">${about}</p>`; document.querySelector("#hear").append(box);
    for (const [name, text, what, heights] of pair) {
      const b = document.createElement("button"), w = 110 / heights.length; b.type = "button"; b.className = "hear"; b.setAttribute("aria-pressed", false);
      b.innerHTML = `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path class="go" d="M3 1l12 7-12 7z"/><path class="stop" d="M2 2h12v12H2z"/></svg><span>${name}<small>${text}</small></span><svg viewBox="0 0 110 28" preserveAspectRatio="none" aria-hidden="true">${heights.map((h, i) => `<rect x="${i * w}" y="${28 - h}" width="${w * .7}" height="${h}"/>`).join("")}</svg>`;
      const bars = [...b.querySelectorAll("rect")], note = b.querySelector("small");
      b.onclick = () => { const on = b.getAttribute("aria-pressed") === "true"; stop(); if (!on) play(b, what, bars, note, text); }; box.append(b);
    }
  }
  // Any other sound button on the page ends the comparison.
  addEventListener("click", (e) => { if (e.target.closest?.("button:not(.hear)")) stop(); }, true);
})();
