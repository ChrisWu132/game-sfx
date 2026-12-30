// What must never break: a code cannot be guessed, used twice or used from another browser; a link belongs to one person; only money that Stripe signed for opens anything; the free amount is counted once.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
registerHooks({ resolve: (s, c, n) => s.endsWith(".json") ? { ...n(s, { ...c, importAttributes: { type: "json" } }), importAttributes: { type: "json" } } : n(s, c) });
const worker = (await import("../src/worker.js")).default, { TOOLS } = await import("../src/worker.js"), { codeFor } = await import("../src/full.js"), { RULES } = await import("../src/rules.js");
const S = "https://anvolworks.com/games", full = Object.keys(JSON.parse(readFileSync(new URL("../full.json", import.meta.url), "utf8"))), DAY = 864e5;

// D1 as far as we use it, over node:sqlite.
const d1 = (db) => { const st = (q, v = []) => ({ bind: (...x) => st(q, x), run: async () => ({ meta: { changes: Number(db.prepare(q).run(...v).changes) } }), all: async () => ({ results: db.prepare(q).all(...v) }), first: async () => db.prepare(q).get(...v) ?? null, go: () => /^\s*SELECT/i.test(q) ? { results: db.prepare(q).all(...v) } : { meta: { changes: Number(db.prepare(q).run(...v).changes) } } });
  return { prepare: (q) => st(q.replace(/\?(\d)/g, "?$1")), batch: async (all) => { db.exec("BEGIN"); try { const r = all.map((s) => s.go()); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; } } }; };
let db, usage, env, box, list, waits, mailUp;
beforeEach(() => {
  db = new DatabaseSync(":memory:"); db.exec(readFileSync(new URL("../accounts.sql", import.meta.url), "utf8")); usage = new DatabaseSync(":memory:"); usage.exec("CREATE TABLE usage (day TEXT, server TEXT, ours INTEGER, client TEXT, what TEXT, n INTEGER NOT NULL, PRIMARY KEY (day, server, ours, client, what))");
  box = []; list = []; waits = []; mailUp = true;
  env = { FULL_KEY: "k", ACCOUNTS: d1(db), USAGE: d1(usage), SITE: S, PAY_URL: "https://pay.example/x", PAY_LINK: "plink_1", PAY_LIVE: "true", STRIPE_HOOK: "whsec", OUR_ADDRESS: "192.0.2.7", MAIL: { fetch: async (u, i) => { if (!mailUp) return Response.json({ later: true }); const a = JSON.parse(i.body); if (a.list) { list.push(a); return Response.json({ saved: true }); } box.push(a); return Response.json({ sent: true }); } } };
});
const go = async (url, init) => { const r = await worker.fetch(new Request(url, init), env, { waitUntil: (p) => waits.push(p) }); await Promise.all(waits); return r; };
const get = async (args, base = S, headers = {}) => (await (await go(`${base}/mcp`, { method: "POST", headers: { "user-agent": "Claude-User", ...headers }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_game_sounds", arguments: args } }) })).json()).result.structuredContent;
const post = (link, fields, cookie = "", headers = {}) => go(link, { method: "POST", headers: { origin: "https://anvolworks.com", cookie, "cf-connecting-ip": "203.0.113.5", ...headers }, body: new URLSearchParams({ l: new URL(link).searchParams.get("l"), ...fields }) });
const cookies = (r) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "), text = async (r) => (await r).text(), n = (r) => r.from_full_library?.length || 0;
const ask = async (events = full.slice(0, 6)) => { const r = await get({ events }); return { r, link: r.sign_in.link_for_the_user, account: /acc-\w+/.exec(r.sign_in.what_to_do)[0] }; };
const start = async (link, email = "ann@example.com") => { const r = await post(link, { email }); return { r, cookie: cookies(r), code: box.at(-1)?.data.code }; };
const enter = async (email, events) => { const a = await ask(events), { cookie, code } = await start(a.link, email), r = await post(a.link, { code }, cookie); assert.match(await text(r), /You are signed in/); return { ...a, cookie: cookies(r) }; };
const counted = () => Object.fromEntries(usage.prepare("SELECT ours || ' ' || what AS k, SUM(n) AS n FROM usage WHERE what LIKE 'quota:%' OR what LIKE 'rare:%' GROUP BY 1").all().map((r) => [r.k, r.n]));

test("common sounds never need an account; the first three recordings come at once, from the fourth on there is a link and no price", async () => {
  const names = Object.keys(JSON.parse(readFileSync(new URL("../events.json", import.meta.url), "utf8")).events).slice(0, 40), plain = await get({ events: names }); assert.equal(plain.sounds.length, 40); assert.ok(!plain.sign_in);
  assert.ok(!(await get({ events: full.slice(0, 3) })).sign_in);
  const { r } = await ask(); assert.equal(n(r), 3); assert.deepEqual(r.sign_in.waiting.map((w) => w.event), full.slice(3, 6)); assert.ok(!/\$|from=mcp/.test(JSON.stringify(r)));
  const list = async (base) => (await (await go(`${base}/mcp`, { method: "POST", body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' })).json()).result.tools;
  const ours = JSON.stringify(await list(S)); assert.ok(!/\$|pay|No account or key/i.test(ours.replace("bought the full library: their code, which starts with GS-", "").replace("after paying", ""))); assert.match(ours, /signs in once with their email/);
  assert.deepEqual(await list("https://games.anvolworks.com"), TOOLS);
});
test("games.anvolworks.com, and a worker without the database, answer as before", async () => {
  const g = await get({ events: full.slice(0, 6), account: "acc-x" }, "https://games.anvolworks.com"); assert.ok(!g.sign_in && !/\$|signin/.test(JSON.stringify(g))); assert.deepEqual(g.missing, ["velcro", "pinball flipper"]); assert.equal((await go("https://games.anvolworks.com/signin?l=x", { headers: {} }).catch(() => ({ status: 404 }))).status, 404);
  delete env.ACCOUNTS; const was = await get({ events: full.slice(0, 6) }); assert.match(was.full_library_note, /\$19 once/); assert.equal(was.in_full_library_not_free.length, 3);
});
test("email, code, and the rest comes; the account value alone, or the link alone, opens nothing", async () => {
  const { link, account } = await ask(); assert.equal(n(await get({ events: full.slice(0, 6), account })), 3); assert.equal(n(await get({ events: full.slice(0, 6), account: new URL(link).searchParams.get("l") })), 3);
  const html = await text(go(link)); assert.ok(html.includes(full[3]) && /Only go on if your own AI gave you this link/.test(html) && /scrambled form/.test(html));
  const { r, cookie, code } = await start(link, " Ann.Lee+x@Gmail.com "); assert.match(await text(r), /We sent a code/); assert.match(code, /^\d{6}$/); assert.equal(box[0].letter, "game-code"); assert.ok(!r.headers.getSetCookie().some((c) => !/Secure; HttpOnly; SameSite=Lax/.test(c)));
  assert.match(await text(post(link, { code: code.slice(0, 3) + " " + code.slice(3) }, cookie)), /You are signed in/);
  const all = await get({ events: full.slice(0, 6), account }); assert.equal(n(all), 6); assert.match(all.free_recordings, /^3 of 30 used/); assert.equal((await get({ events: full.slice(0, 6), account })).free_recordings, all.free_recordings, "asking again costs nothing"); assert.match(all.listen.url, /unlock=SET-/);
  const kept = JSON.stringify(["accounts", "tickets", "codes", "grants"].map((t) => db.prepare(`SELECT * FROM ${t}`).all())); assert.ok(!/ann|gmail/i.test(kept.replaceAll(full[3], "")) && !kept.includes(account) && !kept.includes(new URL(link).searchParams.get("l")) && !kept.includes(`"${code}"`));
});
test("the box for news is empty at first; who leaves it empty is on no list, and gets just as much", async () => {
  const { link, account } = await ask(), html = await text(go(link)); assert.match(html, /<input type="checkbox" name="news" value="1">Email me when new sounds are added, at most once a month\./); assert.ok(!/ checked/.test(html));
  const s = await start(link); assert.equal((await post(link, { code: s.code, news: "ann@example.com" }, s.cookie)).status, 400, "it cannot be added on the way"); assert.match(await text(post(link, { code: s.code }, s.cookie)), /You are signed in/); assert.deepEqual(list, []); assert.equal(n(await get({ events: full.slice(0, 6), account })), 6);
});
test("who ticks it is on the list only after the right code, with the address that got the code", async () => {
  const { link, account } = await ask(), r = await post(link, { email: "Ann.Lee+x@Example.com", news: "1" }), cookie = cookies(r), { code } = box[0].data, email = "ann.lee+x@example.com"; assert.ok((await text(r)).includes(`name="news" value="${email}"`));
  const wrong = await post(link, { code: String((Number(code) + 1) % 1e6).padStart(6, "0"), news: email }, cookie); assert.equal(wrong.status, 400); assert.ok((await text(wrong)).includes(`name="news" value="${email}"`)); assert.equal((await post(link, { code, news: "eve@example.com" }, cookie)).status, 400, "another address"); assert.deepEqual(list, []);
  assert.ok(!/lee/i.test(JSON.stringify(["accounts", "tickets", "codes"].map((t) => db.prepare(`SELECT * FROM ${t}`).all()))));
  assert.match(await text(post(link, { code, news: email }, cookie)), /We will email you when new sounds are added/); assert.deepEqual(list, [{ list: "game-sounds-sign-in", email, came: "/games/signin", ours: 0 }]); assert.equal(n(await get({ events: full.slice(0, 6), account })), 6);
});
test("one person has one free amount, however the address is spelled", async () => {
  await enter("a.nn@gmail.com"); await enter("ANN+games@googlemail.com"); await enter("ann@example.com"); assert.equal(db.prepare("SELECT COUNT(*) n FROM accounts").get().n, 2);
});
test("a code: five tries, also at the same moment; ten minutes; once; only the newest; only in the browser that asked", async () => {
  const wrong = (c) => String((Number(c) + 1) % 1e6).padStart(6, "0"); let { link } = await ask(), s = await start(link);
  assert.equal((await post(link, { code: s.code }, "")).status, 400, "no cookie"); assert.equal((await post(link, { code: s.code }, "__Secure-gs-try=" + "0".repeat(32))).status, 400, "another browser");
  await Promise.all(Array.from({ length: 20 }, () => post(link, { code: wrong(s.code) }, s.cookie))); assert.equal(db.prepare("SELECT MAX(tries) n FROM codes").get().n, 5); assert.match(await text(post(link, { code: s.code }, s.cookie)), /does not work any more/, "the right one after five wrong ones");
  const s2 = await start(link), s3 = await start(link); assert.equal((await post(link, { code: s2.code }, s2.cookie)).status, 400, "an older code"); assert.match(await text(start(link).then((x) => x.r)), /Too many codes/); assert.equal(box.length, 3);
  const both = await Promise.all([1, 2].map(() => post(link, { code: s3.code }, s3.cookie))); assert.deepEqual(both.map((r) => r.status).sort(), [200, 410], "once");
  ({ link } = await ask()); s = await start(link, "bob@example.com"); db.prepare("UPDATE codes SET at = at - ?").run(10 * 6e4 + 1); assert.equal((await post(link, { code: s.code }, s.cookie)).status, 400, "too late");
});
test("a link belongs to the first person: nobody else can take it over or see that it was used well", async () => {
  const a = await enter("ann@example.com"); for (const r of [await go(a.link), await post(a.link, { email: "eve@example.com" }), await post(a.link, { go: "1" }, (await enter("eve@example.com")).cookie)]) assert.equal(r.status, 410);
  assert.match(await text(go(a.link, { headers: { cookie: a.cookie } })), /You are signed in/); const b = await ask(); db.prepare("UPDATE tickets SET at = at - ? WHERE account IS NULL").run(48 * 36e5 + 1); assert.equal((await go(b.link)).status, 410, "nobody came for two days");
  assert.equal((await go(`${S}/signin?l=${"0".repeat(32)}`)).status, 410);
});
test("a browser that signed in before needs one click; a changed cookie or a form on another site does not work", async () => {
  const a = await enter("ann@example.com"), b = await ask(); assert.match(await text(go(b.link, { headers: { cookie: a.cookie } })), /Continue as before/);
  for (const headers of [{ origin: "https://evil.example" }, { origin: "null" }]) assert.equal((await post(b.link, { go: "1" }, a.cookie, headers)).status, 403);
  assert.ok(!/You are signed in/.test(await text(post(b.link, { go: "1" }, a.cookie.replace(/__Secure-gs=\w/, (m) => m.slice(0, -1) + (m.endsWith("0") ? "1" : "0")))))); assert.match(await text(post(b.link, { go: "1" }, a.cookie)), /You are signed in/);
  assert.equal(n(await get({ events: full.slice(0, 9), account: b.account })), 9); assert.equal(db.prepare("SELECT COUNT(*) n FROM accounts").get().n, 1);
  db.prepare("UPDATE tickets SET bound = bound - ?").run(30 * DAY + 1); assert.ok((await get({ events: full.slice(0, 9), account: b.account })).sign_in, "after thirty days there is a new link");
});
test("when the letter does not go out, the page says so and nothing is left behind", async () => {
  const { link } = await ask(); mailUp = false; assert.match(await text(post(link, { email: "ann@example.com" })), /could not send a code/); delete env.MAIL; assert.equal((await post(link, { email: "ann@example.com" })).status, 400); assert.equal(db.prepare("SELECT COUNT(*) n FROM codes").get().n, 0);
  assert.equal((await post(link, { email: "not an address" })).status, 400);
});
test("thirty in thirty days from the first one, not more when asked three times at once; then a price, and the first three still come", async () => {
  const { account } = await enter("ann@example.com"); await Promise.all([0, 14, 28].map((i) => get({ events: full.slice(i, i + 17), account }))); assert.equal(db.prepare("SELECT COUNT(*) n FROM grants").get().n, 30);
  const r = await get({ events: full.slice(60, 66), account }), u = r.free_recordings_used_up; assert.equal(n(r), 3); assert.equal(u.not_given.length, 3); assert.match(u.for_the_user, /^30 of 30/); assert.match(u.for_the_user, /\$19 once/); assert.match(u.for_the_user, new RegExp(`start on ${new Date(Date.now() + 30 * DAY).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}`));
  db.prepare("UPDATE accounts SET start = start - ?").run(30 * DAY); db.prepare("UPDATE grants SET start = start - ?").run(30 * DAY); assert.equal(n(await get({ events: full.slice(60, 66), account })), 6); assert.match((await get({ events: full.slice(60, 66), account })).free_recordings, /^3 of 30/); assert.equal(RULES.free, 30);
});
const hook = (type, o, { key = "whsec", live = true, age = 0 } = {}) => { const body = JSON.stringify({ type, livemode: live, data: { object: o } }), t = Math.floor(Date.now() / 1000) - age; return go(`${S}/stripe`, { method: "POST", headers: { "stripe-signature": `t=${t},v1=${createHmac("sha256", key).update(`${t}.${body}`).digest("hex")}` }, body }); };
test("only money that Stripe signed for lifts the limit; twice is once; a refund takes it back, also when it comes first", async () => {
  const { account } = await enter("ann@example.com"); db.prepare("UPDATE accounts SET start = ?").run(Date.now()); for (let i = 0; i < 30; i++) db.prepare("INSERT INTO grants SELECT id, ?, start FROM accounts").run(`y${i}`);
  const six = { events: full.slice(0, 6), account }, link = /https:\S+\/pay\?for=(\w+)/.exec((await get(six)).free_recordings_used_up.for_the_user), html = await text(go(link[0])); assert.match(html, new RegExp(`https://pay.example/x\\?client_reference_id=games-acc-${link[1]}-web`));
  const paid = { payment_status: "paid", payment_intent: "pi_1", payment_link: "plink_1", client_reference_id: `games-acc-${link[1]}-web` }, done = "checkout.session.completed";
  assert.equal((await hook(done, paid, { key: "x" })).status, 400); assert.equal((await hook(done, paid, { age: 400 })).status, 400);
  for (const [o, opt] of [[paid, { live: false }], [{ ...paid, payment_status: "unpaid" }], [{ ...paid, payment_link: "plink_other" }], [{ ...paid, client_reference_id: "games-pack-web" }], [{ ...paid, client_reference_id: `games-acc-${"0".repeat(32)}-web` }]]) { assert.equal((await hook(done, o, opt)).status, 200); assert.equal(n(await get(six)), 3); }
  await hook(done, paid); await hook(done, paid); assert.equal(n(await get(six)), 6); assert.match(await text(go(link[0])), /There is no limit now/); assert.equal(counted()["0 quota:paid"], 1);
  await hook("charge.refunded", { payment_intent: "pi_1", refunded: false }); assert.equal(n(await get(six)), 6, "a part refund"); await hook("charge.refunded", { payment_intent: "pi_1", refunded: true }); assert.equal(n(await get(six)), 3);
  await hook("charge.refunded", { payment_intent: "pi_2", refunded: true }); await hook(done, { ...paid, payment_intent: "pi_2" }); assert.equal(n(await get(six)), 3); await hook(done, { ...paid, payment_intent: "pi_3" }); assert.equal(n(await get(six)), 6);
  await hook("charge.dispute.funds_withdrawn", { payment_intent: "pi_3" }); assert.equal(n(await get(six)), 3, "the bank took the money back");
});
test("a buyer's old code still opens everything, with or without an account", async () => { assert.equal(n(await get({ events: full.slice(0, 9), unlock: codeFor("k", "cs_live_1") })), 9); });
test("every step is counted, ours apart, and only as a number", async () => {
  await get({ events: ["jump"] }); const { link, account } = await ask(); await go(link); await go(link); const { cookie, code } = await start(link); await post(link, { code }, cookie); for (const i of [0, 17, 34]) await get({ events: full.slice(i, i + 17), account });
  const p = /https:\S+\/pay\?for=\w+/.exec((await get({ events: full.slice(70, 76), account })).free_recordings_used_up.for_the_user)[0]; await go(p); assert.deepEqual(counted(), { "0 quota:fourth": 1, "0 quota:in": 1, "0 quota:link": 1, "0 quota:offer": 2, "0 quota:open": 1, "0 quota:out": 2, "0 quota:pay": 1, "0 rare:0": 1, "0 rare:16": 1, "0 rare:17": 2, "0 rare:5": 1, "0 rare:6": 1 }); // one name in the list is also a common sound
  const us = { headers: { "cf-connecting-ip": "192.0.2.7" } }, b = await ask(); await go(b.link, us); const s = await start(b.link, "us@example.com"); await post(b.link, { code: s.code }, s.cookie, us.headers); assert.equal(counted()["1 quota:open"], 1); assert.equal(counted()["1 quota:in"], 1);
});

test("a sound that waits says what the game has in its place, and the listen page carries the same sign-in link as the answer", async () => {
  const r = await get({ events: [...full.slice(0, 3), "crowd gasp", full[5]], style: "realistic" }), [gasp, last] = r.sign_in.waiting;
  assert.match(gasp.now, /^crowd\.mp3, the closest/); assert.equal(last.now, "nothing");
  const l = new URL(r.sign_in.link_for_the_user).searchParams.get("l"); assert.equal(new URL(r.listen.url).searchParams.get("l"), l);
  assert.ok(!new URL((await get({ events: ["jump"] })).listen.url).searchParams.has("l"));
  const html = readFileSync(new URL("../public/set.html", import.meta.url), "utf8"); assert.match(html, /r\.sign_in\?\.waiting/); assert.ok(!html.includes("${location.href}"), "the text people copy must not carry the sign-in link");
});
