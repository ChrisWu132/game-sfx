// Before publishing to npm: writes every sound as a small script (js/), because Claude artifacts load scripts from npm but not audio.
import { readdirSync, readFileSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { dirname } from "node:path";
const from = new URL("public/sounds/", import.meta.url).pathname, to = new URL("js/", import.meta.url).pathname;
rmSync(to, { recursive: true, force: true });
let n = 0;
for (const f of readdirSync(from, { recursive: true })) if (f.endsWith(".mp3")) {
  const id = f.slice(0, -4); mkdirSync(dirname(to + id), { recursive: true }); n++;
  writeFileSync(`${to}${id}.js`, `(globalThis.gameSounds ||= {})[${JSON.stringify(id)}] = "${readFileSync(from + f).toString("base64")}";\n`);
}
console.log(n, "sounds written to js/");
