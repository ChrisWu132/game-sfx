// The whole way on the trial address, with the shop's real mail code and a database online. The details are in ../test/account.test.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { B, get, letters, login, payEvent, post } from "./lib.mjs";
const full = Object.keys(JSON.parse(readFileSync(new URL("../full.json", import.meta.url), "utf8"))), n = (r) => r.from_full_library?.length || 0, ok = (s) => console.log("ok ", s), who = process.argv[2] || "ann@example.com";
const r = await get({ events: full.slice(0, 8) }), link = r.sign_in.link_for_the_user, account = /acc-\w+/.exec(r.sign_in.what_to_do)[0], ask = (from, to) => get({ events: full.slice(from, to), account }); assert.equal(n(r), 3); assert.ok(!JSON.stringify(r).includes("$")); assert.ok(!JSON.stringify(r).includes("anvolworks.com")); ok("three recordings without an account, then a link, no price");
assert.equal((await fetch(r.from_full_library[0].url)).status, 200); assert.equal(n(await ask(0, 8)), 3); ok("the file downloads; the account value opens nothing yet");
assert.match((await post(link, { email: "stranger@example.org" })).html, /could not send a code/); assert.equal((await letters("stranger@example.org")).length, 0); ok("the letter is not approved, so a stranger gets none");
assert.match((await login(link, who)).html, /You are signed in/); assert.equal(n(await ask(0, 8)), 8); ok("email, code, and the rest is there");
for (const i of [8, 25, 42]) await ask(i, i + 17); const out = (await ask(60, 66)).free_recordings_used_up; assert.match(out.for_the_user, /^30 of 30/); assert.match(out.for_the_user, /\$19 once/); ok(out.for_the_user.slice(0, 150));
const ref = /pay\?for=(\w+)/.exec(out.for_the_user)[1], page = await (await fetch(`${B}/games/pay?for=${ref}`)).text(); assert.ok(page.includes(`/play-money?client_reference_id=games-acc-${ref}`) && !page.includes("stripe.com") && page.includes("Only pay if your own AI gave you this link")); ok("the payment page leads to play money only");
assert.match(await payEvent(ref, {}, { key: "wrong" }), /^400/); assert.match(await payEvent(ref, {}, { livemode: true }), /Not for this shop/); assert.equal(n(await ask(60, 66)), 3); await payEvent(ref); await payEvent(ref); assert.equal(n(await ask(60, 72)), 12); ok("a forged payment does nothing; the real one lifts the limit at once");
await payEvent(ref, { refunded: true }, { type: "charge.refunded" }); assert.equal(n(await ask(60, 66)), 3); ok("a refund takes it back");
