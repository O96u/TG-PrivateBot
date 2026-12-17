// Generated from migrations/0001_initial.sql; keep in sync with the migration.
export const initialSchema=[
  "CREATE TABLE IF NOT EXISTS bot_users(uid TEXT PRIMARY KEY, verified_until INTEGER NOT NULL, first_verified INTEGER NOT NULL, trusted INTEGER NOT NULL DEFAULT 0, blocked INTEGER NOT NULL DEFAULT 0, introduced INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS bot_challenges(uid TEXT PRIMARY KEY, nonce TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS bot_rate(k TEXT NOT NULL,bucket INTEGER NOT NULL,n INTEGER NOT NULL,PRIMARY KEY(k,bucket))",
  "CREATE TABLE IF NOT EXISTS bot_cas(uid TEXT PRIMARY KEY,listed INTEGER NOT NULL,expires INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS bot_updates(id INTEGER PRIMARY KEY,created INTEGER NOT NULL,payload TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,lease INTEGER NOT NULL DEFAULT 0,retry_at INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS bot_hold(id INTEGER PRIMARY KEY AUTOINCREMENT,uid TEXT NOT NULL,message_id INTEGER NOT NULL,reason TEXT NOT NULL,created INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'held',snapshot TEXT NOT NULL DEFAULT '',UNIQUE(uid,message_id))",
  "CREATE INDEX IF NOT EXISTS bot_hold_status ON bot_hold(status,created)",
  "CREATE TABLE IF NOT EXISTS bot_map(admin_msg_id TEXT PRIMARY KEY,user_id TEXT NOT NULL,source_msg_id INTEGER)",
  "CREATE TABLE IF NOT EXISTS bot_fingerprints(hash TEXT NOT NULL,uid TEXT NOT NULL,seen INTEGER NOT NULL,PRIMARY KEY(hash,uid))",
  "CREATE TABLE IF NOT EXISTS bot_settings(k TEXT PRIMARY KEY,v TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS bot_delivery(k TEXT PRIMARY KEY,status TEXT NOT NULL,created INTEGER NOT NULL,result_id INTEGER)",
  "CREATE INDEX IF NOT EXISTS bot_updates_pending ON bot_updates(status,retry_at,lease)",
  "CREATE INDEX IF NOT EXISTS bot_map_source ON bot_map(user_id,source_msg_id)"
];
export async function initializeDatabase(env){await env.TG_BOT_DB.batch(initialSchema.map(sql=>env.TG_BOT_DB.prepare(sql)));}
export async function databaseReady(env){const r=await env.TG_BOT_DB.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();const names=new Set(r.results.map(x=>x.name));return initialSchema.filter(x=>x.startsWith('CREATE TABLE')).every(x=>names.has(x.split(' ')[5].split('(')[0]));}
