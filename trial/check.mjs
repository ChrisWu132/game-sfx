// The whole way, against a running trial: node check.mjs http://localhost:8799
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { call, get, login, payEvent, signin } from "./lib.mjs";
const B = process.argv[2], step = (s) => console.log("ok ", s), json = (r) => r.out.structuredContent, n = (o) => o.sounds.length + (o.from_full_library?.length || 0);
const names = Object.keys(JSON.parse(readFileSync(new URL("../events.json", import.meta.url), "utf8")).events), COMMON = names.slice(0, 40), RARE = ["receipt printer", "velcro strap"];
const TWENTY = names.slice(0, 20);

for (const m of ["a", "b"]) { const r = await get(B, m, { events: TWENTY.slice(0, 12) }); assert.equal(r.status, 200); assert.equal(json(r).sounds.length, 12); assert.ok(!json(r).sign_in); }
step("12 common sounds need no account, both ways");
for (const args of [{ events: TWENTY }, { events: RARE }]) { const r = await get(B, "a", args); assert.equal(r.status, 401); assert.match(r.auth, /^Bearer .*resource_metadata=".*\/\.well-known\/oauth-protected-resource\/a\/mcp".*scope="sounds"/); }
step("a: more than 12, or a rare one, is a real 401 with the header");
for (const p of ["", "/a/mcp"]) assert.equal((await (await fetch(`${B}/.well-known/oauth-protected-resource${p}`)).json()).resource, `${B}/a/mcp`);
for (const body of [{ method: "initialize", id: 1, params: {} }, { method: "tools/list", id: 2 }, { method: "notifications/initialized" }]) assert.ok((await fetch(`${B}/a/mcp`, { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", ...body }) })).ok);
step("both metadata addresses answer; connecting and listing need no account");

const L = await login(B); assert.ok(L.tokens.access_token, JSON.stringify(L.tokens)); assert.ok(L.tokens.refresh_token); assert.ok(L.as.client_id_metadata_document_supported && L.as.code_challenge_methods_supported.includes("S256") && L.as.token_endpoint_auth_methods_supported.includes("none"));
assert.match(L.html, /localhost/); assert.ok(!/type="?(email|password)/.test(L.html));
step("a: sign-in with Claude Code's own client document, a loopback address on a random port, PKCE");
assert.equal((await L.post(L.form)).status, 400); step("a: a code works once");
await assert.rejects(login(B, { redirect: "https://evil.example/callback" })); step("a: another redirect address is refused");
{ const M = await login(B), r = await M.post({ ...M.form, code_verifier: "x".repeat(43) }); assert.equal(r.status, 400); } step("a: a wrong PKCE verifier is refused");
assert.equal((await get(B, "a", { events: ["jump"] }, { token: "made-up" })).status, 401); step("a: a made-up token is refused, even for a free call");
const R = await login(B), fresh = await (await R.post({ grant_type: "refresh_token", refresh_token: R.tokens.refresh_token, client_id: L.form.client_id })).json(); assert.ok(fresh.access_token); step("a: the token renews");

const T = { token: fresh.access_token }, r20 = await get(B, "a", { events: [...TWENTY.slice(0, 18), ...RARE] }, T); assert.equal(n(json(r20)), 20); assert.ok(json(r20).from_full_library.length >= 2); const used = json(r20).free_sounds;
assert.equal(json(await get(B, "a", { events: [...TWENTY.slice(0, 18), ...RARE] }, T)).free_sounds, used); step(`a: signed in, all 20 come; asking again costs nothing (${used})`);
assert.equal((await fetch(json(r20).from_full_library[0].url)).status, B.includes("localhost") ? 404 : 200);

const B1 = json(await get(B, "b", { events: [...TWENTY, ...RARE] })); assert.equal(B1.sounds.length, 12); assert.equal(B1.sign_in.still_to_come.length, 10); const ticket = /acc-[\w-]+/.exec(B1.sign_in.link_for_the_user)[0];
assert.equal(json(await get(B, "b", { events: B1.sign_in.still_to_come, account: ticket })).sounds.length, 8); step("b: 12 now, 10 waiting; the ticket gives nothing before the click");
assert.equal((await fetch(B1.sign_in.link_for_the_user, { method: "POST", headers: { origin: "https://evil.example" } })).status, 403);
assert.match((await signin(B1.sign_in.link_for_the_user)).html, /You are signed in/); assert.equal(n(json(await get(B, "b", { events: B1.sign_in.still_to_come, account: ticket }))), 10); step("b: after the click the rest comes");

const more = async (args, t) => json(await get(B, "b", { ...args, account: ticket }, t));
let last; for (const style of ["retro", "realistic", "scifi"]) last = await more({ events: COMMON, style }); const up = last.free_sounds_used_up; assert.ok(up, "limit reached"); assert.match(up.for_the_user, /60 of 60/); assert.match(up.for_the_user, /\$19 once/); assert.ok(up.not_given.length); step(`limit: ${up.for_the_user.slice(0, 60)}...`);
const both = await Promise.all([1, 2, 3].map((i) => more({ events: COMMON.slice(i * 5, i * 5 + 5), style: "casual" }))); assert.ok(both.every((o) => /60 of 60/.test(o.free_sounds || o.free_sounds_used_up.for_the_user))); step("limit: three calls at once do not pass it");
const link = /https?:\/\/\S+\/pay\?for=(\S+)/.exec(up.for_the_user), ref = link[1]; assert.match(await (await fetch(link[0])).text(), /\$19 once/);
assert.match(await payEvent(B, ref, { key: "wrong" }), /^400/); assert.match(await payEvent(B, ref, { status: "unpaid" }), /Ignored/); assert.match(await payEvent(B, ref), /Marked as paid/); assert.match(await payEvent(B, ref), /Nothing to do/);
const all = await more({ events: COMMON, style: "scifi" }); assert.equal(n(all), 40); assert.ok(!all.free_sounds_used_up); step("paid: a forged event is refused, the real one counts once, the next call has no limit");
assert.equal((await call(B, "a", { events: ["jump"], unlock: "GS-0000000000000000-0000000000000000" })).status, 200);
for (const p of ["/signin?t=x", "/pay", "/set?want=jump"]) assert.match((await fetch(B + p)).headers.get("x-robots-tag"), /noindex/); assert.ok(!/anvolworks\.com\/games/.test(JSON.stringify([B1, all, r20]))); step("pages say noindex, no answer leads to the live site");
