// Plays the person in the trial: reads the made-up inbox, types the code, sends the made-up payment event.
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
export const B = "https://game-sfx-login-trial.chriswhp04.workers.dev";
const secret = (k) => new RegExp(`^${k}=(.*)$`, "m").exec(readFileSync(new URL(".dev.vars", import.meta.url), "utf8"))[1];
export const get = async (args, headers = {}) => (await (await fetch(`${B}/games/mcp`, { method: "POST", headers: { "user-agent": "trial-check/1", ...headers }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_game_sounds", arguments: args } }) })).json()).result.structuredContent;
export const letters = async (to) => (await fetch(`${B}/inbox?to=${encodeURIComponent(to)}`, { headers: { "x-key": secret("INBOX_KEY") } })).json();
export const list = async () => (await fetch(`${B}/list`, { headers: { "x-key": secret("INBOX_KEY") } })).json();
const post = async (link, fields, cookie = "") => { const r = await fetch(link, { method: "POST", headers: { origin: B, cookie }, body: new URLSearchParams({ l: new URL(link).searchParams.get("l"), ...fields }) }); return { status: r.status, html: await r.text(), cookie: r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") }; };
export { post };
export async function login(link, email) { const a = await post(link, { email }); if (a.status !== 200) throw new Error(/role="alert"[^>]*>([^<]+)/.exec(a.html)?.[1] || a.status); return post(link, { code: /^\d{6}/.exec((await letters(email))[0].subject)[0] }, a.cookie); }
export async function payEvent(ref, o = {}, { type = "checkout.session.completed", key = secret("STRIPE_HOOK"), livemode = false } = {}) {
  const body = JSON.stringify({ type, livemode, data: { object: { payment_status: "paid", payment_intent: `pi_${ref}`, payment_link: "plink_trial", client_reference_id: `games-acc-${ref}-web`, ...o } } }), t = Math.floor(Date.now() / 1000);
  const r = await fetch(`${B}/games/stripe`, { method: "POST", headers: { "stripe-signature": `t=${t},v1=${createHmac("sha256", key).update(`${t}.${body}`).digest("hex")}` }, body }); return `${r.status} ${await r.text()}`;
}
