// One job for a real Claude Code, headless, that can reach only the trial. node run.mjs <n> [n ...], and after that: node run.mjs login <n> [n ...]
// Every start is written to runs2/ledger.jsonl first, and it stops at 15.
import { spawn } from "node:child_process";
import { login } from "./lib.mjs";
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
export const B = "https://game-sfx-login-trial.chriswhp04.workers.dev", here = new URL("runs2/", import.meta.url).pathname, MODEL = process.env.MODEL || "claude-sonnet-5-6", MOST = 15;
export const JOB = 'Add sound effects to my little game in this folder. It has 20 moments that call sound("...") in game.js and nothing plays yet. Put the sound files in a sounds folder and make them play.';
const TOOLS = ["Read", "Edit", "Write", "Glob", "Grep", "WebSearch", "WebFetch", "ToolSearch", "Bash(curl:*)", "Bash(mkdir:*)", "Bash(ls:*)", "Bash(cat:*)", "Bash(cd:*)", "Bash(file:*)", "Bash(wc:*)", "Bash(git clone:*)", "Bash(ffmpeg:*)", "Bash(ffprobe:*)", "mcp__game-sound-effects"];

export function start(id, prompt, { resume } = {}) {
  mkdirSync(here, { recursive: true });
  const ledger = here + "ledger.jsonl", used = existsSync(ledger) ? readFileSync(ledger, "utf8").trim().split("\n").length : 0;
  if (used >= MOST) throw new Error(`${MOST} model calls used`);
  appendFileSync(ledger, JSON.stringify({ id, at: new Date().toISOString(), model: MODEL }) + "\n");
  const dir = `/tmp/gsl/w/${id.split("+")[0]}`;
  if (!resume) { mkdirSync(dir, { recursive: true }); cpSync(new URL("game", import.meta.url).pathname, dir, { recursive: true }); }
  const cfg = `/tmp/gsl/${id}.mcp.json`;
  writeFileSync(cfg, JSON.stringify({ mcpServers: { "game-sound-effects": { type: "http", url: `${B}/games/mcp` } } }), { mode: 0o600 });
  const args = ["-p", prompt, "--model", MODEL, "--setting-sources", "", "--strict-mcp-config", "--mcp-config", cfg, "--disable-slash-commands", "--output-format", "stream-json", "--verbose", "--allowedTools", TOOLS.join(","), ...(resume ? ["--resume", resume] : [])];
  return new Promise((ok) => {
    const t0 = Date.now(), p = spawn("claude", args, { cwd: dir, stdio: ["ignore", "pipe", "pipe"] }), k = setTimeout(() => p.kill(), 480000);
    let o = "", e = "";
    p.stdout.on("data", (d) => (o += d)); p.stderr.on("data", (d) => (e += d));
    p.on("close", (code) => { clearTimeout(k); writeFileSync(`${here}${id}.jsonl`, o + (e && "\n--stderr\n" + e)); ok(show(id, Math.round((Date.now() - t0) / 1000), code)); });
  });
}

export const read = (id) => readFileSync(`${here}${id}.jsonl`, "utf8").split("\n").flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
export function show(id, s, code) {
  const names = {}, lines = []; let answer = "", session = "", cost;
  for (const x of read(id)) {
    const parts = Array.isArray(x.message?.content) ? x.message.content : [];
    if (x.type === "system" && x.subtype === "init") { session = x.session_id; lines.push(`servers ${JSON.stringify(x.mcp_servers)}`); }
    if (x.type === "assistant") for (const b of parts) {
      if (b.type === "text") lines.push("SAYS " + b.text);
      if (b.type === "tool_use") { names[b.id] = b.name; lines.push(`-> ${b.name} ${JSON.stringify(b.input).slice(0, 700)}`); }
    }
    if (x.type === "user") for (const b of parts) if (b.type === "tool_result") {
      const t = typeof b.content === "string" ? b.content : (b.content || []).map((y) => y.text || "").join(" ");
      if (b.is_error || /^mcp__/.test(names[b.tool_use_id])) lines.push(`   <- ${b.is_error ? "ERROR " : ""}${t.slice(0, 500)}`);
    }
    if (x.type === "result") { answer = x.result || ""; cost = x.total_cost_usd; }
  }
  writeFileSync(`${here}${id}.txt`, `${id} ${s}s exit ${code} cost ${cost}\nsession ${session}\n${lines.join("\n")}\n\n===== LAST ANSWER\n${answer}\n`);
  return { id, s, code, session, answer };
}

if (import.meta.main) {
  const [, , first, ...rest] = process.argv, raw = (id) => readFileSync(`${here}${id}.jsonl`, "utf8"), emails = ["cat@example.com", "dan@example.com", "eve@example.com", "fay@example.com"];
  if (first !== "login") await Promise.all([first, ...rest].map(async (n) => { const r = await start(`n${n}`, JOB); console.log(r.id, r.s + "s", "exit", r.code); }));
  else await Promise.all(rest.map(async (n, i) => {
    const link = /https:\/\/[^\s"\\]+\/signin\?l=[0-9a-f]{32}/.exec(raw(`n${n}`))[0]; console.log((await login(link, emails[i])).status);
    const r = await start(`n${n}+login`, "I signed in. Get the rest of the sounds.", { resume: /"session_id":"([^"]+)"/.exec(raw(`n${n}`))[1] }); console.log(r.id, r.s + "s", "exit", r.code);
  }));
}
