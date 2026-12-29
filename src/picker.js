// What the Sounds button inside a game (public/picker.js) shows: for each event the free takes, then the real recordings in the full library.
import { findFull, link, paid } from "./full.js";
const PAY = "https://buy.stripe.com/9B6fZ9eKD8W6h2S9WQbZe07";
const STEPS = ["swap", "loud", "real", "pay", "copy", "code", "share", "set-hand", "set-share", "set-install"]; // what the panel and the page for a set report, nothing else is counted

// Events whose name finds a recording of something else: a bow for a gunshot, an electric razor for a spark.
const OTHER = new Set("gunshot electric crow sprinkle hiss generator engine hit jump coin arrow breath whoosh cloth fridge item_pickup shield monkey leaves".split(" "));
export function choices(set, origin, key, unlock, ours) {
  const open = paid(key, unlock), real = (list) => list.map((t) => ({ id: t.id, title: t.title, seconds: t.seconds, listen: `${origin}/full/p/${t.id}.mp3`, ...(open && { url: link(key, origin, t.id) }) }));
  const full = (s) => { const base = s.save_as.replace(".mp3", ""), f = key && ((s.event.toLowerCase().replace(/[ -]/g, "_") !== base && findFull(s.event, true)) || (!OTHER.has(base) && findFull(base.replace(/_/g, " "), true))); return f ? { real_name: f.name, real: real(f.takes) } : {}; };
  const has = new Set(), once = (s) => !has.has(s.event) && has.add(s.event);
  return {
    sounds: [
      ...set.sounds.filter(once).map((s) => ({ event: s.event, file: s.save_as, takes: [s.url, ...(s.alternates || [])], ...full(s) })),
      ...(set.from_full_library || []).filter(once).map((s) => ({ event: s.event, file: s.save_as, title: s.recording, takes: [s.url, ...(s.alternates || [])] })),
      ...(set.in_full_library_not_free || []).filter(once).map((s) => ({ event: s.event, file: s.save_as, takes: [], ...full({ event: s.save_as.replace(".mp3", "").replace(/_/g, " "), save_as: s.save_as }) })),
    ],
    price: "$19 once", buy: `${PAY}?client_reference_id=games-picker-${ours ? "us" : "web"}`, open, ...(unlock && !open && { wrong_code: true }),
  };
}
export const step = (s) => STEPS.includes(s) ? `picker:${s}` : null;
