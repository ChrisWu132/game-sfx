// Puts sign-in online, or takes it back, in one command. Run in this folder.
//   node release.mjs up         tests, the tables, deploy, a look at the result. First it writes down which version is online now
//   node release.mjs hook       once, before the first "up": tells the real Stripe account to report payments to us, and hands the signing secret straight to Cloudflare
//   node release.mjs back       the version that was online before "up", exactly as it was. Nothing is deleted: accounts and payments stay, and a buyer's code keeps working
//   add  trial  to do the same with the trial address
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const [what, trial] = process.argv.slice(2), dir = trial ? "trial" : ".", site = trial ? "https://game-sfx-login-trial.chriswhp04.workers.dev/games" : "https://anvolworks.com/games", name = trial ? "game-sfx-login-trial" : "game-sfx", file = `${dir}/before.json`;
const run = (cmd, args, opt = {}) => execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], ...opt }), wrangler = (...a) => run(process.env.WRANGLER || new URL("../agent-org/worker/node_modules/.bin/wrangler", import.meta.url).pathname, a, { cwd: dir }), stop = (why) => { console.error(why); process.exit(1); };
const tools = async () => { const r = await fetch(`${site}/mcp?us=1`, { method: "POST", body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' }); return JSON.stringify((await r.json()).result.tools); };
const until = async (good) => { for (let i = 0; i < 20; i++) { if (await good().catch(() => false)) return true; await new Promise((r) => setTimeout(r, 1500)); } return false; };

if (what === "up") {
  if (!trial) {
    const letters = `../kits/dist/approved.json`; if (!existsSync(letters) || !JSON.parse(readFileSync(letters, "utf8")).includes("game-code")) stop("Chris has not approved the letter with the code, or kits is not deployed with it. Nothing was done.");
    if (!/"ACCOUNTS"/.test(readFileSync("wrangler.jsonc", "utf8"))) stop("wrangler.jsonc has no ACCOUNTS database. Nothing was done.");
    if (!JSON.parse(wrangler("secret", "list", "--name", name)).some((s) => s.name === "STRIPE_HOOK")) stop("The secret STRIPE_HOOK is missing, so payments would not reach an account. Nothing was done.");
  }
  run("node", ["--test"]);
  const version = JSON.parse(wrangler("deployments", "list", "--name", name, "--json")).at(-1).versions[0].version_id, was = await tools();
  if (!/signs in once with their email/.test(was)) writeFileSync(file, JSON.stringify({ version, tools: was })); // a second "up", with a fix, still leads back to before sign-in
  else if (!existsSync(file)) stop("Sign-in is online already, and before.json, which says what was there before it, is not in this folder. Nothing was done.");
  console.log("online until now:", version);
  wrangler("d1", "execute", "ACCOUNTS", "--remote", "--yes", "--file", trial ? "../accounts.sql" : "accounts.sql"); wrangler("deploy");
  if (!await until(async () => /signs in once with their email/.test(await tools()) && (await fetch(`${site}/signin?l=x`)).status === 410)) stop(`It does not answer as it should. Take it back: node release.mjs back ${trial || ""}`);
  console.log("Sign-in is online. To take it back: node release.mjs back", trial || "");
} else if (what === "back") {
  const { version, tools: was } = JSON.parse(readFileSync(file, "utf8")); wrangler("rollback", version, "--name", name, "--yes", "--message", "Back to before sign-in");
  if (!await until(async () => await tools() === was)) stop("The rollback ran, but the tool list is not the one from before. Look at it now.");
  console.log("Back to", version, "- the tool list is the same as before, word for word");
} else if (what === "hook" && !trial) {
  const stripe = (...a) => { const t = run("stripe", [...a, "--live"], { stdio: ["ignore", "pipe", "pipe"] }); return JSON.parse(t.slice(t.indexOf("{"))); }, url = `${site}/stripe`;
  if (stripe("get", "/v1/account").id !== "acct_1U9YOT1304o8GpSc") stop("The stripe command line answered for another account. Nothing was made.");
  if (stripe("webhook_endpoints", "list", "--limit", "100").data.some((e) => e.url === url)) stop("It is there already. Its secret cannot be read again: delete it in Stripe first if you need a new one.");
  const made = stripe("webhook_endpoints", "create", "-c", "-d", `url=${url}`, ...["checkout.session.completed", "checkout.session.async_payment_succeeded", "charge.refunded", "charge.dispute.funds_withdrawn"].flatMap((e) => ["-d", `enabled_events[]=${e}`]));
  try { run(process.env.WRANGLER || new URL("../agent-org/worker/node_modules/.bin/wrangler", import.meta.url).pathname, ["secret", "put", "STRIPE_HOOK", "--name", name], { input: made.secret, stdio: ["pipe", "ignore", "ignore"] }); console.log("Stripe reports to", url); }
  catch { stripe("webhook_endpoints", "delete", made.id, "-c"); stop("Cloudflare did not take the secret, so the webhook was removed again"); }
} else stop("node release.mjs hook | up | back  [trial]");
