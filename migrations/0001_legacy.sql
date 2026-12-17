-- Review production schema before applying; no existing tables are modified.
CREATE TABLE IF NOT EXISTS blocks (user_id TEXT PRIMARY KEY, is_blocked INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS msg_map (admin_msg_id TEXT PRIMARY KEY, user_id TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS user_first (user_id TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS lastmsg (user_id TEXT PRIMARY KEY, ts INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS fraud (user_id TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS verify (user_id TEXT PRIMARY KEY, question TEXT, answer INTEGER, passed INTEGER NOT NULL DEFAULT 0);
