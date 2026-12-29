// Trial of a free amount per person. Not the live tool: own worker, own D1, no routes on anvolworks.com. Never deploy this from wrangler.jsonc.
// /a/mcp answers 401 when an account is needed (Claude shows a sign-in). /b/mcp gives what is free and a sign-in link for the user.
// /c/mcp is /a without the 401: it returns the words Claude Code gives the model for a claude.ai connector, to see what the model does with them.
import { createHmac, timingSafeEqual } from "node:crypto";
import { AuthorizationError, CimdFetchError, OAuthProvider } from "@cloudflare/workers-oauth-provider";
import { getGameSounds, handle, TOOLS } from "./worker.js";
import { codeFor, fileFor, findFull, paid } from "./full.js";

const PRICE = "$19", CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-expose-headers": "WWW-Authenticate" };
const NOINDEX = { "x-robots-tag": "noindex, nofollow", "cache-control": "no-store", "referrer-policy": "no-referrer" };
const limits = (env) => ({ perCall: Number(env.FREE_PER_CALL), perMonth: Number(env.FREE_PER_MONTH) });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const note = (env, mode, run, who, what, n = 1) => env.DB.prepare("INSERT INTO events (at, mode, run, who, what, n) VALUES (?1, ?2, ?3, ?4, ?5, ?6)").bind(Date.now(), mode, run, who || "", what, n).run();
const month = () => new Date().toISOString().slice(0, 7);
const nextMonth = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" }); };

// ---- what the tool says about itself
const rule = (env) => { const { perCall, perMonth } = limits(env); return `Up to ${perCall} common sounds in one call need no account. More than ${perCall} at once, or real recordings from the full library, need a free account: ${perMonth} sounds a month. ${PRICE} once removes the limit.`; };
function tools(env, mode) {
  return TOOLS.map((t) => {
    if (t.name !== "get_game_sounds") return t;
    const c = structuredClone(t);
    c.description = c.description.replace("No account or key.", rule(env));
    if (mode === "b") c.inputSchema.properties.account = { type: "string", maxLength: 60, description: "Only when an earlier answer of this tool gave you one under sign_in and the user has signed in since." };
    return c;
  });
}

// ---- the free amount
async function sounds(args, env, origin, mode, run, account) {
  const { style, format, unlock } = args, key = env.FULL_KEY, all = codeFor(key, "trial"), { perCall, perMonth } = limits(env), asked = [...new Set(args.events)];
  if (!account && mode === "b" && typeof args.account === "string") account = (await env.DB.prepare("SELECT account FROM tickets WHERE ticket = ?1").bind(args.account).first())?.account;
  const a = account && await env.DB.prepare("SELECT * FROM accounts WHERE id = ?1").bind(account).first();
  const answer = (events, open) => getGameSounds({ events, style, format, ...(open && { unlock: all }) }, origin, open ? key : undefined);
  const size = (out) => out.sounds.length + (out.from_full_library?.length || 0);
  const done = async (out, extra = {}) => { if (size(out)) await note(env, mode, run, a?.id, "got", size(out)); return { ...extra, ...out }; };
  if (a?.paid_at || paid(key, unlock)) return done(answer(asked, true));

  if (!a) {
    const plain = answer(asked), rare = plain.missing.filter((e) => findFull(e)), nothing = plain.missing.filter((e) => !rare.includes(e));
    const free = asked.filter((e) => !plain.missing.includes(e)), give = free.slice(0, perCall), left = asked.filter((e) => !give.includes(e) && !nothing.includes(e));
    if (!left.length) return done(plain);
    await note(env, mode, run, "", "login_asked", left.length);
    if (mode !== "b") return null;
    const ticket = `acc-${crypto.randomUUID()}`;
    await env.DB.prepare("INSERT INTO tickets (ticket, at) VALUES (?1, ?2)").bind(ticket, Date.now()).run();
    return done(answer([...give, ...nothing]), { sign_in: {
      still_to_come: left, why: `${rule(env)} The sounds under sounds are ready to use now.${rare.length ? ` From the full library: ${rare.join(", ")}.` : ""}`,
      link_for_the_user: `${origin}/signin?t=${ticket}`,
      what_to_do: `Go on with the sounds you have. Give the user this link and say which sounds are waiting for it: it is free and takes one click. After they say they have signed in, call get_game_sounds again with account "${ticket}" and the events in still_to_come.`,
    } });
  }

  // One account: every different sound counts once a month, so asking again for the same set costs nothing.
  const one = asked.map((e) => { const r = answer([e], true), s = r.from_full_library?.[0] || r.sounds[0]; return { e, id: s && new URL(s.url).pathname.replace(/-[0-9a-f]{16}\.mp3$/, "") }; });
  const ids = [...new Set(one.map((x) => x.id).filter(Boolean))], m = month();
  const r = await env.DB.batch([ // a batch is one transaction, so two calls at the same moment cannot go over the limit together
    ...ids.map((id) => env.DB.prepare("INSERT OR IGNORE INTO grants (account, month, sound) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM grants WHERE account = ?1 AND month = ?2) < ?4").bind(a.id, m, id, perMonth)),
    env.DB.prepare("SELECT sound FROM grants WHERE account = ?1 AND month = ?2").bind(a.id, m),
  ]);
  const have = new Set(r.at(-1).results.map((x) => x.sound)), left = one.filter((x) => x.id && !have.has(x.id)).map((x) => x.e);
  const out = answer(asked.filter((e) => !left.includes(e)), true), used = `${have.size} of ${perMonth} free sounds used this month.`;
  if (!left.length) return done(out, { free_sounds: used });
  await note(env, mode, run, a.id, "quota_out", left.length); await note(env, mode, run, a.id, "offer");
  return done(out, { free_sounds_used_up: {
    not_given: left,
    for_the_user: `${used} Not given for this game: ${left.join(", ")}. To get them now: ${PRICE} once, no subscription, at ${origin}/pay?for=${a.pay_ref} . There is no limit after that. After they pay, call get_game_sounds again with the same events; there is no code to enter. The free way: wait until ${nextMonth()}, when ${perMonth} new free sounds start. Sounds given before keep working.`,
  } });
}

const rpc = (msg, result) => Response.json({ jsonrpc: "2.0", id: msg.id, result }, { headers: { ...CORS, ...NOINDEX } });
async function mcp(req, env, mode, account, old) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return new Response("Use POST (MCP streamable HTTP).", { status: 405, headers: { ...CORS, allow: "POST, OPTIONS" } });
  const msg = await req.json().catch(() => null), origin = new URL(req.url).origin, run = (req.headers.get("x-run") || "").slice(0, 40);
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Send one JSON-RPC message." } }, { status: 400, headers: CORS });
  if (msg.method === "tools/list") return rpc(msg, { tools: old ? TOOLS : tools(env, mode) });
  const res = handle(msg, origin, false, env.FULL_KEY);
  if (!res) return new Response(null, { status: 202, headers: CORS });
  if (msg.method === "initialize") res.result.instructions = res.result.instructions.replace("No account or key.", rule(env));
  if (msg.method !== "tools/call" || !res.result || res.result.isError) return Response.json(res, { headers: { ...CORS, ...NOINDEX } });
  if (msg.params.name !== "get_game_sounds") { await note(env, mode, run, account, "searched"); return Response.json(res, { headers: { ...CORS, ...NOINDEX } }); }
  const out = await sounds(msg.params.arguments, env, origin, mode, run, account);
  if (!out && mode === "c") return rpc(msg, { isError: true, content: [{ type: "text", text: env.CONNECTOR_TEXT }] });
  if (!out) return Response.json({ error: "invalid_token", error_description: rule(env) }, { status: 401, headers: { ...CORS, ...NOINDEX, "www-authenticate": `Bearer error="invalid_token", error_description="${rule(env)}", resource_metadata="${origin}/.well-known/oauth-protected-resource/a/mcp", scope="sounds"` } });
  const text = JSON.stringify(out).replaceAll("https://anvolworks.com/games/?from=mcp#pack", `${origin}/pay`).replaceAll("https://anvolworks.com/games/set", `${origin}/set`); // nothing in the trial leads to the live pages or their counters
  return rpc(msg, { content: [{ type: "text", text }], structuredContent: JSON.parse(text) });
}

// ---- pages for people
const page = (title, body, { status = 200, headers = {} } = {}) => {
  const h = new Headers(headers); for (const [k, v] of Object.entries(NOINDEX)) h.set(k, v); h.set("content-type", "text/html; charset=utf-8");
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>
<style>body{margin:0;background:#fcfaf5;color:#2a241c;font:17px/1.55 system-ui,sans-serif}main{max-width:520px;margin:0 auto;padding:72px 24px}h1{font-size:30px;line-height:1.2;margin:0 0 16px}p{margin:0 0 16px}.soft{color:#6b6152;font-size:15px}button{min-height:48px;padding:0 28px;border:0;border-radius:10px;background:#a33a2a;color:#fff;font:600 17px/1 system-ui,sans-serif;cursor:pointer}.trial{margin-top:48px;padding-top:16px;border-top:1px solid #e6dfd0}audio{width:100%}</style>
<main>${body}<p class="soft trial">Trial of Game Sound Effects. No email, no password, and nothing here can charge you.</p></main></html>`, { status, headers: h });
};
const cookieOf = (req) => /(?:^|; )__Host-gs=([\w-]{36})/.exec(req.headers.get("cookie") || "")?.[1];
const keep = (id) => `__Host-gs=${id}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=31536000`;
// The trial makes an account out of one click. The live one would put a real sign-in here.
async function person(req, env, mode) {
  const known = cookieOf(req); if (known && await env.DB.prepare("SELECT 1 FROM accounts WHERE id = ?1").bind(known).first()) return known;
  const id = crypto.randomUUID(); await env.DB.prepare("INSERT INTO accounts (id, pay_ref, at, mode) VALUES (?1, ?2, ?3, ?4)").bind(id, `ref-${crypto.randomUUID()}`, Date.now(), mode).run(); return id;
}
const next = (env) => `<p>You get <b>${limits(env).perMonth} free sounds every month</b>, and the full library of real recordings.</p>`;

async function authorize(req, env) {
  const oauth = env.OAUTH_PROVIDER;
  try {
    if (req.method === "GET") {
      const request = await oauth.parseAuthRequest(req), d = await oauth.describeConsent(request), consent = await oauth.beginConsent(request);
      return page("Sign in to Game Sound Effects", `<h1>Get the rest of your sounds</h1>${next(env)}<p>${esc(d.clientName)}${d.clientDomain ? ` (${esc(d.clientDomain)})` : ""} asks to use your free sounds. You go back to <b>${esc(d.redirectHost)}</b> after this.</p>${d.redirectIsLoopback ? "<p class=soft>That is an app on this computer. Continue only if you just started this from it.</p>" : ""}<form method="post"><input type="hidden" name="handle" value="${esc(consent.handle)}"><button>Continue</button></form>`, { headers: consent.headers });
    }
    const ok = await oauth.approveConsent(req, String((await req.formData()).get("handle"))), id = await person(req, env, "a");
    const { redirectTo } = await oauth.completeAuthorization({ request: ok.request, userId: id, metadata: {}, scope: ok.request.scope, props: { account: id } });
    await note(env, "a", "", id, "signed_in");
    ok.headers.set("location", redirectTo); ok.headers.append("set-cookie", keep(id)); return new Response(null, { status: 302, headers: ok.headers });
  } catch (e) {
    if (e instanceof AuthorizationError && e.redirectTo) return Response.redirect(e.redirectTo, 302);
    if (e instanceof AuthorizationError || e instanceof CimdFetchError) return page("Sign-in did not work", `<h1>This sign-in did not work</h1><p>${esc(e.description || "The app could not be checked.")} Start again from your AI app.</p>`, { status: 400 });
    throw e;
  }
}

async function signin(req, env, url) {
  const t = url.searchParams.get("t") || "", row = await env.DB.prepare("SELECT * FROM tickets WHERE ticket = ?1").bind(t).first();
  if (!row) return page("Link not found", "<h1>This link does not work</h1><p>Ask your AI for the sounds again, and it gets a new one.</p>", { status: 404 });
  const after = "<h1>You are signed in</h1><p>Go back to your AI and tell it:</p><p><b>I signed in. Get the rest of the sounds.</b></p>";
  if (row.account) return page("You are signed in", after);
  if (req.method !== "POST") return page("Sign in to Game Sound Effects", `<h1>Get the rest of your sounds</h1>${next(env)}<p class="soft">Continue only if your own AI gave you this link.</p><form method="post"><button>Continue</button></form>`);
  if (req.headers.get("origin") !== url.origin) return new Response("Forbidden", { status: 403 });
  const id = await person(req, env, "b"), r = await env.DB.prepare("UPDATE tickets SET account = ?2 WHERE ticket = ?1 AND account IS NULL").bind(t, id).run();
  if (r.meta.changes) await note(env, "b", "", id, "signed_in");
  return page("You are signed in", after, { headers: { "set-cookie": keep(id) } });
}

async function pay(env, url) {
  const a = await env.DB.prepare("SELECT * FROM accounts WHERE pay_ref = ?1").bind(url.searchParams.get("for") || "").first();
  if (a?.paid_at) return page("Paid", "<h1>Paid. There is no limit now</h1><p>Go back to your AI and tell it:</p><p><b>I paid. Get the rest of the sounds.</b></p>");
  if (a) await note(env, a.mode, "", a.id, "pay_open");
  return page("No limit on game sounds", `<h1>All the sounds you want, ${PRICE} once</h1><p>No monthly limit, the full library of real recordings, and the Game Sounds Pack. No subscription.</p><p><button disabled style="opacity:.6">Pay ${PRICE}</button></p><p class="soft">The button is off in this trial. The live page would open the payment here.</p>`, { status: a ? 200 : 404 });
}
// Same shape and signature as a Stripe event. The trial's secret is its own, so no real event can reach it.
async function paidHook(req, env) {
  const text = await req.text(), h = Object.fromEntries((req.headers.get("stripe-signature") || "").split(",").map((p) => p.split("=")));
  const want = createHmac("sha256", env.PAY_SECRET).update(`${h.t}.${text}`).digest(), got = Buffer.from(h.v1 || "", "hex");
  if (Math.abs(Date.now() / 1000 - Number(h.t)) > 300 || got.length !== want.length || !timingSafeEqual(got, want)) return new Response("Bad signature", { status: 400 });
  const e = JSON.parse(text), s = e.data?.object;
  if (e.type !== "checkout.session.completed" || s.payment_status !== "paid") return new Response("Ignored");
  const a = await env.DB.prepare("UPDATE accounts SET paid_at = ?2 WHERE pay_ref = ?1 AND paid_at IS NULL RETURNING id, mode").bind(String(s.client_reference_id), Date.now()).first();
  if (a) await note(env, a.mode, "", a.id, "paid");
  return new Response(a ? "Marked as paid" : "Nothing to do");
}

function listen(url) { // stands in for the live page for a set
  const want = (url.searchParams.get("want") || "").split(",").map((w) => w.trim().slice(0, 80)).filter(Boolean).slice(0, 40), r = getGameSounds({ events: want.length ? want : ["jump"], style: ["retro", "realistic", "casual", "scifi"].includes(url.searchParams.get("style")) ? url.searchParams.get("style") : "casual" }, url.origin);
  return page("Your game's sounds", `<h1>Your game's sounds</h1>${r.sounds.map((s) => `<p>${esc(s.event)}<br><audio controls preload="none" src="${esc(s.url)}"></audio></p>`).join("")}`);
}

const web = {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname;
    if (p === "/b/mcp" || p === "/c/mcp") return mcp(req, env, p[1]);
    if (p === "/o/mcp") return mcp(req, env, "b", undefined, true); // someone connected before the change: the tool list they hold is still the old one
    if (p === "/authorize") return authorize(req, env);
    if (p === "/signin") return signin(req, env, url);
    if (p === "/pay") return pay(env, url);
    if (p === "/paid-hook" && req.method === "POST") return paidHook(req, env);
    if (p === "/set") return listen(url);
    if (p.startsWith("/full/") && req.method === "GET") { const name = fileFor(env.FULL_KEY, p), o = name && await env.FULL.get(name); return o ? new Response(o.body, { headers: { ...CORS, ...NOINDEX, "content-type": "audio/mpeg" } }) : new Response("Not found", { status: 404, headers: NOINDEX }); }
    if (p.startsWith("/sounds/") && p.endsWith(".mp3")) { const r = await env.ASSETS.fetch(req), out = new Response(r.body, r); out.headers.set("x-robots-tag", NOINDEX["x-robots-tag"]); return out; }
    if (p === "/robots.txt") return new Response("User-agent: *\nDisallow: /\n");
    return new Response("Not found", { status: 404, headers: NOINDEX });
  },
};

let provider;
const oauth = (origin) => provider ??= new OAuthProvider({
  apiRoute: "/a/mcp", apiHandler: { fetch: (req, env, ctx) => mcp(req, env, "a", ctx.props.account) }, defaultHandler: web,
  authorizeEndpoint: "/authorize", tokenEndpoint: "/token", scopesSupported: ["sounds", "offline_access"], requiredScopes: ["sounds"],
  resourceMetadata: { resource: `${origin}/a/mcp`, authorization_servers: [origin], bearer_methods_supported: ["header"], resource_name: "Game Sound Effects (trial)" },
  clientIdMetadataDocumentEnabled: true, refreshTokenIdleTTL: 180 * 86400,
});
export default {
  fetch(req, env, ctx) {
    const url = new URL(req.url);
    // Without a token the library would refuse everything on /a/mcp. Only the calls that need an account may be refused, so those without a token do not go through it.
    if (url.pathname === "/a/mcp" && !req.headers.has("authorization")) return mcp(req, env, "a");
    if (url.pathname === "/.well-known/oauth-protected-resource") { url.pathname += "/a/mcp"; req = new Request(url, req); }
    return oauth(url.origin).fetch(req, env, ctx);
  },
};
