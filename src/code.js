// Signs file links and buyers' codes. The worker that hands out the purchase (private repo) uses codeFor too.
import { createHmac } from "node:crypto";
export const sign = (key, text) => createHmac("sha256", key).update(text).digest("hex").slice(0, 16);
export const mac = (key, text) => createHmac("sha256", key).update(text).digest("hex");
// Codes look like GS-<16 hex>-<16 hex>. The first half comes from the payment number, the second proves we made it.
export const codeFor = (key, session) => { const a = sign(key, "buyer:" + session); return `GS-${a}-${sign(key, "code:" + a)}`; };
export const paid = (key, code) => { const m = key && /^GS-([0-9a-f]{16})-([0-9a-f]{16})$/i.exec(String(code || "").trim()); return !!m && sign(key, "code:" + m[1].toLowerCase()) === m[2].toLowerCase(); };
