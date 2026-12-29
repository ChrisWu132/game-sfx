-- The ACCOUNTS database of src/account.js. Nothing here is an email address: who is a scrambled form of one.
CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, who TEXT UNIQUE NOT NULL, pay TEXT UNIQUE NOT NULL, at INTEGER NOT NULL, ours INTEGER NOT NULL, start INTEGER);
CREATE TABLE IF NOT EXISTS grants (account TEXT NOT NULL, sound TEXT NOT NULL, start INTEGER NOT NULL, PRIMARY KEY (account, sound));
CREATE TABLE IF NOT EXISTS tickets (ticket TEXT PRIMARY KEY, link TEXT UNIQUE NOT NULL, at INTEGER NOT NULL, waiting TEXT NOT NULL, opened INTEGER NOT NULL DEFAULT 0, account TEXT, bound INTEGER);
CREATE INDEX IF NOT EXISTS tickets_at ON tickets (at);
CREATE TABLE IF NOT EXISTS codes (id TEXT PRIMARY KEY, link TEXT NOT NULL, who TEXT NOT NULL, code TEXT NOT NULL, browser TEXT NOT NULL, at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS codes_link ON codes (link);
CREATE INDEX IF NOT EXISTS codes_at ON codes (at);
CREATE TABLE IF NOT EXISTS payments (payment TEXT PRIMARY KEY, account TEXT, at INTEGER NOT NULL, refunded INTEGER);
CREATE INDEX IF NOT EXISTS payments_account ON payments (account);
