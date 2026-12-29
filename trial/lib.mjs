// Plays the person and the client in the trial: calls the tool, clicks Continue, sends the made-up payment event.
import { createHash, createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
export const CLIENT = "https://claude.ai/oauth/claude-code-client-metadata"; // the same document Claude Code signs in with
const secret = (k) => new RegExp(`^${k}=(.*)$`, "m").exec(readFileSync(new URL(".dev.vars", import.meta.url), "utf8"))[1];
export const call = (base, mode, args, { token, run = "check", name = "get_game_sounds" } = {}) => fetch(`${base}/${mode}/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "x-run": run, ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });
export const get = async (...a) => { const r = await call(...a); return { status: r.status, auth: r.headers.get("www-authenticate"), out: r.ok ? (await r.json()).result : await r.text() }; };
const jar = (r) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
// Opens an authorize address, clicks Continue, returns where the browser is sent.
export async function click(address, cookie = "") {
  const r = await fetch(address, { headers: { cookie }, redirect: "manual" }), html = await r.text(); if (r.status !== 200) throw new Error(`authorize page ${r.status}: ${html.slice(-400)}`);
  const handle = /name="handle" value="([^"]+)"/.exec(html)[1].replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));
  const p = await fetch(address, { method: "POST", redirect: "manual", headers: { cookie: [cookie, jar(r)].filter(Boolean).join("; "), origin: new URL(address).origin }, body: new URLSearchParams({ handle }) });
  if (p.status !== 302) throw new Error(`continue ${p.status}: ${(await p.text()).slice(-400)}`);
  return { to: p.headers.get("location"), cookie: jar(p), html };
}
export async function login(base, { redirect = "http://localhost:51999/callback" } = {}) {
  const verifier = randomBytes(32).toString("base64url"), challenge = createHash("sha256").update(verifier).digest("base64url"), prm = await (await fetch(`${base}/.well-known/oauth-protected-resource/a/mcp`)).json();
  const as = await (await fetch(`${prm.authorization_servers[0]}/.well-known/oauth-authorization-server`)).json();
  const q = new URLSearchParams({ response_type: "code", client_id: CLIENT, redirect_uri: redirect, code_challenge: challenge, code_challenge_method: "S256", scope: "sounds offline_access", state: "s1", resource: prm.resource });
  const { to, html } = await click(`${as.authorization_endpoint}?${q}`), code = new URL(to).searchParams.get("code");
  const form = { grant_type: "authorization_code", code, client_id: CLIENT, redirect_uri: redirect, code_verifier: verifier, resource: prm.resource };
  const post = (f) => fetch(as.token_endpoint, { method: "POST", body: new URLSearchParams(f) });
  return { as, prm, html, post, form, tokens: await (await post(form)).json() };
}
export async function signin(link) { const r = await fetch(link, { method: "POST", headers: { origin: new URL(link).origin } }); return { status: r.status, html: await r.text() }; }
export async function payEvent(base, ref, { status = "paid", key = secret("PAY_SECRET") } = {}) {
  const body = JSON.stringify({ id: "evt_trial", type: "checkout.session.completed", data: { object: { client_reference_id: ref, payment_status: status } } }), t = Math.floor(Date.now() / 1000);
  const r = await fetch(`${base}/paid-hook`, { method: "POST", headers: { "stripe-signature": `t=${t},v1=${createHmac("sha256", key).update(`${t}.${body}`).digest("hex")}` }, body }); return `${r.status} ${await r.text()}`;
}
