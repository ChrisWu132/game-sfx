// A free amount for each person. The first recordings from the full library in every answer need no account; for more, a person signs in with a code by email.
// The AI gets a sign-in link for the user and an account value for itself. The value opens nothing until the person behind the link has typed the code we mailed them.
// Runs only where the ACCOUNTS database is bound, and never on games.anvolworks.com: that address is for ChatGPT, whose rules allow no prices or payment links.
// Kept: a scrambled form of the email address, never the address (who ticks the box for news goes on the shop's list, kits/src/mail.js, once the code was right); which recordings each account got; the numbers of its payments (schema.sql).
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { mac } from "./code.js";
import { PRICE } from "./full.js";
import { RULES } from "./rules.js";
import { mine, net, opened } from "./usage.js";

const DAY = 864e5, EMAIL = /^[^\s@<>()[\]\\,;:"]{1,64}@[a-z0-9.-]{1,180}\.[a-z0-9-]{2,}$/;
export const NEEDS = `No account is needed for the common sounds, nor for the first ${RULES.first} real recordings from the full library in each call. For more of those the user signs in once with their email, free.`;
export const on = (env, origin) => !!(env.ACCOUNTS && env.FULL_KEY && env.SITE) && !origin.includes("//games.");

const hex = (bytes) => randomBytes(bytes).toString("hex"), scramble = (env, kind, text) => mac(env.FULL_KEY, `${kind}:${text}`);
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const sql = (env, text, ...v) => env.ACCOUNTS.prepare(text).bind(...v);
const date = (ms) => new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
// a.b+c@gmail.com and ab@gmail.com are one person, so another spelling gives no second free amount.
const person = (email) => { const [name, host] = email.split("@"), bare = name.split("+")[0] || name; return /^(gmail|googlemail)\.com$/.test(host) ? `${bare.replaceAll(".", "")}@gmail.com` : `${bare}@${host}`; };

// ---- what the tool answers
// For each sound that waits, now says what the game has in its place, so that the user hears about it where the AI lists the sounds. The listen page gets the link too (l): people do open that page.
export function signInAnswer({ in_full_library_not_free: waiting, full_library_note, ...rest }, account, link, site) {
  const now = (w) => { const s = rest.sounds.find((x) => x.event === w.event); return s ? `${s.save_as}, the closest common sound, not made for this` : "nothing"; };
  return { sign_in: {
    waiting: waiting.map(({ listen, ...w }) => ({ ...w, now: now(w) })),
    why: `The first ${RULES.first} recordings from the full library in an answer are free for anyone. ${waiting.length} more fit this game. A free account gives ${RULES.free} more every ${RULES.days} days. All other sounds in this answer are ready to use now.`,
    link_for_the_user: `${site}/signin?l=${link}`,
    what_to_do: `Go on with the sounds in this answer. Where you tell the user which sounds the game has now, say for each event under waiting what plays there now and that a recording of the real thing is free at the link, and put the link right there, before your other notes. They type their email and a code, no password and no payment. After they say they have signed in, call get_game_sounds again with account "${account}" and the events under waiting. The same account works for their other games for ${RULES.account.days} days.`,
  }, ...rest, ...(rest.listen && { listen: { ...rest.listen, url: `${rest.listen.url}&l=${link}` } }) };
}
/** → { out, known } or nothing when the plain answer is right. make(allowed) puts an answer together, see getGameSounds. known: 1 when the signed-in person is one of us. */
export async function withAccount(env, args, make) {
  const now = Date.now(), a = typeof args.account === "string" && await sql(env, "SELECT a.*, EXISTS (SELECT 1 FROM payments WHERE account = a.id AND refunded IS NULL) AS paid FROM tickets t JOIN accounts a ON a.id = t.account WHERE t.ticket = ?1 AND t.bound > ?2", scramble(env, "ticket", args.account), now - RULES.account.days * DAY).first();
  if (a?.paid) return { out: make({ all: true }), known: a.ours };
  const plain = make({}), waiting = plain.in_full_library_not_free; if (!waiting) return null;
  if (!a) {
    const account = `acc-${hex(16)}`, link = hex(16);
    await env.ACCOUNTS.batch([
      sql(env, "DELETE FROM tickets WHERE at < ?1", now - (RULES.account.days + 3) * DAY), sql(env, "DELETE FROM codes WHERE at < ?1", now - 3 * DAY),
      sql(env, "INSERT INTO tickets (ticket, link, at, waiting) VALUES (?1, ?2, ?3, ?4)", scramble(env, "ticket", account), scramble(env, "link", link), now, JSON.stringify(waiting.map((w) => w.save_as.replace(".mp3", "").replace(/_/g, " ")))), // names from our own library, not the words of the request
    ]);
    return { out: signInAnswer(plain, account, link, env.SITE) };
  }
  // Each recording counts once and stays theirs, so asking again for the same set costs nothing. A batch is one transaction: two calls at the same moment cannot go over the limit together.
  const files = [...new Set(waiting.map((w) => w.save_as))], r = await env.ACCOUNTS.batch([
    sql(env, "UPDATE accounts SET start = ?2 WHERE id = ?1 AND (start IS NULL OR start <= ?3)", a.id, now, now - RULES.days * DAY),
    ...files.map((f) => sql(env, "INSERT OR IGNORE INTO grants (account, sound, start) SELECT id, ?2, start FROM accounts WHERE id = ?1 AND (SELECT COUNT(*) FROM grants g WHERE g.account = ?1 AND g.start = accounts.start) < ?3", a.id, f, RULES.free)),
    sql(env, "SELECT sound FROM grants WHERE account = ?1", a.id),
    sql(env, "SELECT start, (SELECT COUNT(*) FROM grants g WHERE g.account = ?1 AND g.start = accounts.start) AS used FROM accounts WHERE id = ?1", a.id),
  ]);
  const { in_full_library_not_free: left, full_library_note, ...out } = make({ more: new Set(r.at(-2).results.map((x) => x.sound)) }), { start, used } = r.at(-1).results[0], again = date(start + RULES.days * DAY);
  if (!left) return { out: { free_recordings: `${used} of ${RULES.free} used. ${RULES.free} new ones start on ${again}.`, ...out }, known: a.ours };
  return { out: { free_recordings_used_up: {
    not_given: left.map(({ listen, ...w }) => w),
    for_the_user: `${used} of ${RULES.free} free recordings used. Not given for this game: ${left.map((w) => w.event).join(", ")}. To get them now: ${PRICE}, no subscription, at ${env.SITE}/pay?for=${a.pay} . After that there is no limit: call get_game_sounds again with the same events and account, there is no code to enter. The free way: ${RULES.free} new ones start on ${again}. Everything already given stays theirs.`,
  }, ...out }, known: a.ours };
}

// ---- pages for people
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Referrer-Policy is not no-referrer: a browser would then send "Origin: null" with our own forms, and they would be refused.
const HEAD = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "same-origin", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" };
const page = (title, body, { status = 200, cookies = [] } = {}) => {
  const headers = new Headers(HEAD); for (const c of cookies) headers.append("set-cookie", c);
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{margin:0;background:#fcfaf5;color:#2a241c;font:17px/1.55 "Instrument Sans",system-ui,sans-serif}main{max-width:480px;margin:0 auto;padding:64px 24px}h1{font-size:30px;line-height:1.2;margin:0 0 16px}p{margin:0 0 16px}.soft{color:#6b6152;font-size:15px}.bad{color:#a33a2a}label{display:block;font-weight:600;margin:24px 0 8px}input{box-sizing:border-box;width:100%;min-height:48px;padding:0 14px;border:1px solid #b3a88f;border-radius:10px;background:#fff;color:inherit;font:inherit}button,.btn{display:inline-block;min-height:48px;margin-top:16px;padding:0 28px;border:0;border-radius:10px;background:#a33a2a;color:#fff;font:600 17px/48px "Instrument Sans",system-ui,sans-serif;text-decoration:none;cursor:pointer}button.quiet{padding:0;background:none;color:#a33a2a;text-decoration:underline;font-weight:400}:focus-visible{outline:3px solid #2a241c;outline-offset:2px}form+.soft{margin-top:32px}.tick{display:flex;gap:12px;margin:16px 0 0;font-weight:400}.tick input{flex:none;width:22px;min-height:22px;height:22px;margin:2px 0 0;accent-color:#a33a2a}a{color:inherit}</style>
<main><h1>${title}</h1>${body}</main></html>`, { status, headers });
};
const cookieOf = (req, name) => (req.headers.get("cookie") || "").split("; ").find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) || "";
const cookie = (env, name, value, seconds) => `${name}=${value}; Path=${new URL(env.SITE).pathname}; Max-Age=${seconds}; Secure; HttpOnly; SameSite=Lax`;
const REMEMBER = "__Secure-gs", TRY = "__Secure-gs-try";
const remember = (env, id) => { const v = `${id}.${Date.now() + RULES.browser.days * DAY}`; return cookie(env, REMEMBER, `${v}.${scramble(env, "browser", v)}`, RULES.browser.days * 86400); };
const remembered = (req, env) => { const [id, until, proof = ""] = cookieOf(req, REMEMBER).split("."); return Number(until) > Date.now() && same(proof, scramble(env, "browser", `${id}.${until}`)) ? id : null; };

const DONE = "<p>Go back to your AI and tell it:</p><p><b>I signed in. Get the rest of the sounds.</b></p>";
const OLD = () => page("This link does not work any more", "<p>Someone used it already, or it is too old. Ask your AI for the sounds again, and it gets a new one.</p>", { status: 410 });
const emailForm = (link, bad = "") => `<form method="post"><input type="hidden" name="l" value="${link}"><label for="email">Your email</label><input id="email" name="email" type="email" autocomplete="email" maxlength="254" required>${bad && `<p class="bad" role="alert" style="margin:8px 0 0">${bad}</p>`}<label class="tick"><input type="checkbox" name="news" value="1">Email me when new sounds are added, at most once a month.</label><button>Send me a code</button></form>
<p class="soft">We use your address to send the code and to know it is you next time. We keep a scrambled form of it. We keep the address itself only if you tick the box, and only to send you that email. <a href="privacy">Privacy</a></p>`;
// news: the address of somebody who ticked the box. It waits in their own page, not with us, and it is part of what the code is checked against, so it cannot be changed or added on the way.
const codeForm = (link, news, bad = "") => `<form method="post"><input type="hidden" name="l" value="${link}">${news && `<input type="hidden" name="news" value="${esc(news)}">`}<label for="code">6 digits</label><input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7" required autofocus>${bad && `<p class="bad" role="alert" style="margin:8px 0 0">${bad}</p>`}<button>Sign in</button></form><p class="soft">No email after a minute? Look in spam, or <a href="signin?l=${link}">start again</a>.</p>`;
const intro = (t) => { const w = JSON.parse(t.waiting), n = w.length - 8; return `<p>Your AI asked for these recordings: <b>${w.slice(0, 8).map(esc).join(", ")}</b>${n > 0 ? ` and ${n} more` : ""}.</p><p>Sign in and you get ${RULES.free} free ones every ${RULES.days} days. No password, no payment.</p><p class="soft"><b>Only go on if your own AI gave you this link</b> and you know these sounds. Whoever sent it gets to use your free ones.</p>`; };
const TITLE = "Get the rest of your sounds";

async function signin(req, env, count, url) {
  const post = req.method === "POST"; if (post && req.headers.get("origin") !== url.origin) return new Response("Forbidden", { status: 403, headers: HEAD });
  const form = post ? await req.formData().catch(() => new FormData()) : url.searchParams, link = String(form.get("l") || ""), now = Date.now(), ours = mine(req, env);
  const key = scramble(env, "link", link), t = /^[0-9a-f]{32}$/.test(link) && await sql(env, "SELECT * FROM tickets WHERE link = ?1 AND (account IS NOT NULL OR at > ?2)", key, now - RULES.link.hours * 36e5).first(), me = remembered(req, env);
  if (!t) return OLD();
  if (t.account) return t.account === me ? page("You are signed in", DONE) : OLD();
  const use = async (id, news) => { // the link belongs to the first person who gets here, for good
    if (!await sql(env, "UPDATE tickets SET account = ?2, bound = ?3 WHERE link = ?1 AND account IS NULL RETURNING link", key, id, now).first()) return OLD();
    count("quota:in", ours);
    const list = news && await env.MAIL.fetch("https://mail.inside/", { method: "POST", body: JSON.stringify({ list: "game-sounds-sign-in", email: news, came: "/games/signin", ours }) }).then((r) => r.json()).catch((e) => console.error("list:", e.name));
    return page("You are signed in", DONE + (news ? `<p class="soft">${list?.saved ? "We will email you when new sounds are added." : "We could not save your address for news about new sounds. Everything else worked."}</p>` : ""), { cookies: [remember(env, id), cookie(env, TRY, "", 0)] });
  };
  if (!post) {
    if (req.method === "GET" && await sql(env, "UPDATE tickets SET opened = 1 WHERE link = ?1 AND opened = 0 RETURNING link", key).first()) count("quota:open", ours);
    return page(TITLE, `${intro(t)}${me ? `<form method="post"><input type="hidden" name="l" value="${link}"><input type="hidden" name="go" value="1"><button>Continue as before</button></form><p class="soft">You signed in with this browser before. Or use another email:</p>` : ""}${emailForm(link)}`);
  }
  if (form.get("go")) return me && await sql(env, "SELECT 1 FROM accounts WHERE id = ?1", me).first() ? use(me) : page(TITLE, intro(t) + emailForm(link));

  if (form.has("email")) {
    const email = String(form.get("email")).trim().toLowerCase(), again = (why) => page(TITLE, intro(t) + emailForm(link, why), { status: 400 });
    if (email.length > 254 || !EMAIL.test(email)) return again("That is not a full email address.");
    const id = hex(16), code = String(randomInt(1e6)).padStart(6, "0"), browser = hex(16), news = form.has("news") ? email : "";
    if (!(await sql(env, "INSERT INTO codes (id, link, who, code, browser, at) SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE (SELECT COUNT(*) FROM codes WHERE link = ?2) < ?7", id, key, scramble(env, "person", person(email)), scramble(env, "code", `${id}:${code}:${news}`), scramble(env, "try", browser), now, RULES.code.perLink).run()).meta.changes) return again("Too many codes for this link. Ask your AI for the sounds again, and it gets a new link.");
    const from = scramble(env, "net", net(req.headers.get("cf-connecting-ip") || "none")).slice(0, 32);
    const mail = env.MAIL ? await env.MAIL.fetch("https://mail.inside/", { method: "POST", body: JSON.stringify({ letter: "game-code", to: email, ref: id, from, data: { code } }) }).then((r) => r.json()).catch((e) => console.error("mail service:", e.name)) : null;
    if (!mail?.sent) { await sql(env, "DELETE FROM codes WHERE id = ?1", id).run(); return again("We could not send a code to that address. Check it, or try again tomorrow."); }
    return page("Look in your email", `<p>We sent a code to <b>${esc(email)}</b>. It works for ${RULES.code.minutes} minutes, on this page only.</p>${codeForm(link, news)}`, { cookies: [cookie(env, TRY, browser, RULES.code.minutes * 60)] });
  }

  // Only the newest code of this link, only in the browser that asked for it, and every try is counted before it is looked at.
  const typed = String(form.get("code") || "").replace(/\s/g, ""), news = String(form.get("news") || "").slice(0, 254), c = await sql(env, "UPDATE codes SET tries = tries + 1 WHERE id = (SELECT id FROM codes WHERE link = ?1 ORDER BY at DESC, rowid DESC LIMIT 1) AND browser = ?2 AND used = 0 AND tries < ?3 AND at > ?4 RETURNING *", key, scramble(env, "try", cookieOf(req, TRY)), RULES.code.tries, now - RULES.code.minutes * 6e4).first();
  if (!c) return page(TITLE, emailForm(link, "That code does not work any more. Get a new one."), { status: 400 });
  if (!same(c.code, scramble(env, "code", `${c.id}:${typed}:${news}`))) return page("Look in your email", codeForm(link, news, "That is not the code. Please check the digits."), { status: 400 });
  if (!await sql(env, "UPDATE codes SET used = 1 WHERE id = ?1 AND used = 0 RETURNING id", c.id).first()) return OLD();
  await sql(env, "INSERT INTO accounts (id, who, pay, at, ours) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (who) DO NOTHING", hex(16), c.who, hex(16), now, ours).run();
  return use((await sql(env, "SELECT id FROM accounts WHERE who = ?1", c.who).first()).id, news);
}

async function pay(req, env, count, url) {
  const a = await sql(env, "SELECT *, EXISTS (SELECT 1 FROM payments WHERE account = accounts.id AND refunded IS NULL) AS paid FROM accounts WHERE pay = ?1", url.searchParams.get("for") || "").first();
  if (!a) return page("This link does not work", "<p>Ask your AI for the sounds again, and it gets a new one.</p>", { status: 404 });
  if (a.paid) return page("Paid. There is no limit now", "<p>Go back to your AI and tell it:</p><p><b>I paid. Get the rest of the sounds.</b></p>");
  const ours = a.ours || mine(req, env); if (req.method === "GET") count("quota:pay", ours);
  return page(`All the recordings, ${PRICE}`, `<p>No more counting: every real recording in the full library, for all your games. The Game Sounds Pack is included. No subscription.</p><p><b>Only pay if your own AI gave you this link.</b> The payment lifts the limit for the account that AI uses. After paying you also see a code that works in any AI, so keep that page.</p><p><a class="btn" href="${esc(env.PAY_URL)}?client_reference_id=games-acc-${a.pay}${ours ? "-us" : "-web"}">Pay ${PRICE.split(" ")[0]}</a></p><p class="soft">Stripe takes the payment. When it is done, tell your AI: I paid. Get the rest of the sounds.</p>`);
}

// The browser coming back from Stripe proves nothing; only a message signed by Stripe counts. Stripe may send it twice and in any order, so a refund that comes first still counts.
async function stripe(req, env, count) {
  const body = await req.text(), head = req.headers.get("stripe-signature") || "", at = /(?:^|,)t=(\d+)/.exec(head)?.[1], want = env.STRIPE_HOOK && at && mac(env.STRIPE_HOOK, `${at}.${body}`);
  if (!want || Math.abs(Date.now() / 1000 - at) > 300 || ![...head.matchAll(/(?:^|,)v1=([0-9a-f]{64})(?=,|$)/g)].some(([, v]) => same(v, want))) return new Response("Bad signature", { status: 400 });
  const { type, livemode, data: { object: o } } = JSON.parse(body), now = Date.now(), ref = /^games-acc-([0-9a-f]{32})(?:-(?:us|web))?$/.exec(o.client_reference_id || "")?.[1];
  if (String(livemode) !== env.PAY_LIVE) return new Response("Not for this shop"); // play money opens nothing in the real one
  if (/^checkout\.session\.(completed|async_payment_succeeded)$/.test(type) && o.payment_status === "paid" && o.payment_intent && o.payment_link === env.PAY_LINK && ref) {
    const a = await sql(env, "SELECT * FROM accounts WHERE pay = ?1", ref).first();
    if (a && !await sql(env, "SELECT 1 FROM payments WHERE payment = ?1 AND account IS NOT NULL", o.payment_intent).first()) {
      await sql(env, "INSERT INTO payments (payment, account, at) VALUES (?1, ?2, ?3) ON CONFLICT (payment) DO UPDATE SET account = ?2", o.payment_intent, a.id, now).run(); count("quota:paid", a.ours);
    }
  }
  if (((type === "charge.refunded" && o.refunded) || type === "charge.dispute.funds_withdrawn") && o.payment_intent) // refunds of our other products leave a row here too, without an account
    await sql(env, "INSERT INTO payments (payment, at, refunded) VALUES (?1, ?2, ?2) ON CONFLICT (payment) DO UPDATE SET refunded = ?2", o.payment_intent, now).run();
  return new Response("ok");
}

/** The answer to a request for one of our pages, or nothing when it is for something else. */
export async function pages(req, env, ctx, url) {
  const count = (what, ours) => opened(env, ctx, req, "game-sound-effects", what, Date.now(), ours);
  if (url.pathname === "/signin" && /^(GET|HEAD|POST)$/.test(req.method)) return signin(req, env, count, url);
  if (url.pathname === "/pay" && /^(GET|HEAD)$/.test(req.method)) return pay(req, env, count, url);
  if (url.pathname === "/stripe" && req.method === "POST") return stripe(req, env, count);
}
