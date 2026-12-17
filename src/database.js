export async function isBlocked(env,uid) {
  const row = await env.TG_BOT_DB.prepare('SELECT is_blocked FROM blocks WHERE user_id=?').bind(String(uid)).first();
  return Number(row?.is_blocked) === 1;
}
export async function setBlock(env,uid,value) {
  await env.TG_BOT_DB.prepare('INSERT INTO blocks(user_id,is_blocked) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET is_blocked=excluded.is_blocked').bind(String(uid),value?1:0).run();
}
export async function getMap(env,messageId) {
  const row = await env.TG_BOT_DB.prepare('SELECT user_id FROM msg_map WHERE admin_msg_id=?').bind(String(messageId)).first();
  return row?.user_id == null ? null : String(row.user_id);
}
