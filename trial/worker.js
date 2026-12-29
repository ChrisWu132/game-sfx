// The trial: the real worker and the shop's real mail code, on an address of its own. Differences: no letter can leave (it is written into a table), the list of people who want news is a made-up one in our own table, money is play money, and nothing leads to the live site.
import main from "../src/worker.js";
import { answer } from "../../../kits-game-code/src/mail.js";

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), here = `${url.origin}/games`;
    if (url.pathname === "/inbox") return req.headers.get("x-key") === env.INBOX_KEY ? Response.json((await env.ACCOUNTS.prepare("SELECT * FROM inbox WHERE \"to\" = ?1 ORDER BY at DESC").bind(url.searchParams.get("to")).all()).results) : new Response("Not found", { status: 404 });
    if (url.pathname === "/list") return req.headers.get("x-key") === env.INBOX_KEY ? Response.json((await env.ACCOUNTS.prepare("SELECT email, product, kind, came, ours FROM emails ORDER BY at").all()).results) : new Response("Not found", { status: 404 });
    if (url.pathname === "/play-money") return new Response("Trial. The live page opens Stripe here. Nothing can be paid on this address.", { headers: { "x-robots-tag": "noindex" } });
    if (url.pathname === "/robots.txt") return new Response("User-agent: *\nDisallow: /\n");
    const EMAIL = { send: (m) => env.ACCOUNTS.prepare("INSERT INTO inbox (at, \"to\", subject, text) VALUES (?1, ?2, ?3, ?4)").bind(Date.now(), m.to, m.subject, m.text).run() };
    const MAIL = { fetch: (u, init) => answer(new Request(u, init), { DB: env.ACCOUNTS, MAIL_SALT: env.MAIL_SALT, MAIL_TEST: env.MAIL_TEST, EMAIL }) };
    const page = url.pathname === "/games/set" && await env.ASSETS.fetch(`${url.origin}/set`); // on workers.dev the real worker sends its pages to the live site
    const r = page || await main.fetch(req, { ...env, MAIL, USAGE: env.ACCOUNTS, SITE: here, PAY_URL: `${url.origin}/play-money` }, ctx), out = new Response(/json|html/.test(r.headers.get("content-type") || "") ? (await r.text()).replaceAll("https://anvolworks.com/games", here) : r.body, r);
    out.headers.set("x-robots-tag", "noindex, nofollow"); out.headers.delete("content-length"); return out;
  },
};
