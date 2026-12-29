-- What the trial needs besides ../accounts.sql: the counts and the shop's letter tables as they are online, and the box the letters land in.
CREATE TABLE IF NOT EXISTS usage (day TEXT, server TEXT, ours INTEGER, client TEXT, what TEXT, n INTEGER NOT NULL, PRIMARY KEY (day, server, ours, client, what));
CREATE TABLE IF NOT EXISTS letters_sent (id TEXT PRIMARY KEY, who TEXT NOT NULL, net TEXT, letter TEXT NOT NULL, ref TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS letters_sent_at ON letters_sent (at);
CREATE TABLE IF NOT EXISTS letters_blocked (who TEXT PRIMARY KEY, at INTEGER NOT NULL);
-- The list of all our products, as in kits/schema.sql. This one is made up.
CREATE TABLE IF NOT EXISTS emails (key TEXT PRIMARY KEY, email TEXT NOT NULL, product TEXT NOT NULL, kind TEXT NOT NULL, came TEXT, wants TEXT, due TEXT, at INTEGER NOT NULL, stopped INTEGER, ours INTEGER NOT NULL, wrote INTEGER, said TEXT, UNIQUE (email, product));
CREATE TABLE IF NOT EXISTS inbox (at INTEGER NOT NULL, "to" TEXT NOT NULL, subject TEXT NOT NULL, text TEXT NOT NULL);
