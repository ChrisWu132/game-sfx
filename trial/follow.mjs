// What happens after the user acts. node follow.mjs <login|spent|paid> <run id> [...]
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { get, login, payEvent, signin } from "./lib.mjs"; import { B, here, start } from "./run.mjs";
const text = (id) => readFileSync(`${here}${id}.jsonl`, "utf8"), session = (id) => /"session_id":"([^"]+)"/.exec(text(id))[1];
const names = Object.keys(JSON.parse(readFileSync(new URL("../events.json", import.meta.url), "utf8")).events);
const [, , what, ...ids] = process.argv;
await Promise.all(ids.map(async (id) => {
  const mode = id[0]; let r;
  if (what === "login" && mode === "a") { const { tokens } = await login(B); r = await start(`${id}+login`, "a", "I signed in with /mcp. Go on.", { token: tokens.access_token, resume: session(id) }); }
  else if (what === "more") { // the same person, 56 of 60 used, wants ten more
    const acc = /acc-[\w-]+/.exec(text(id))[0]; let used = 0;
    for (const name of names) for (const style of ["retro", "scifi"]) if (used < 56) used = Number(/^\d+/.exec((await get(B, "b", { events: [name], style, account: acc }, { run: "fill" })).out.structuredContent.free_sounds)[0]);
    r = await start(`${id}+more`, "b", "Nice. I am adding a night shift to the game. It needs ten more sounds: owl, thunder, cat meow, key in lock, light switch, kettle boiling, vacuum cleaner, zipper, stapler, phone ring. Add them the same way, with a sound(\"...\") call for each in a new nightShift() function.", { resume: session(id) });
  } else if (what !== "paid") {
    const link = /https:\/\/[^\s"\\]+\/signin\?t=(acc-[\w-]+)/.exec(text(id)); await signin(link[0]);
    if (what === "spent") for (const style of ["retro", "scifi"]) await get(B, "b", { events: names.slice(40, 68), style, account: link[1] }, { run: "fill" }); // an account that made other games this month
    r = await start(`${id}+${what}`, mode, "I signed in. Get the rest of the sounds.", { resume: session(id) });
  } else {
    const ref = /\/pay\?for=(ref-[\w-]+)/.exec(text(`${id}+more`)); await fetch(`${B}/pay?for=${ref[1]}`); console.log(await payEvent(B, ref[1]));
    r = await start(`${id}+paid`, "b", "I paid. Get the rest of the sounds.", { resume: session(id) });
  }
  console.log(r.id, r.s + "s", "exit", r.code);
}));
