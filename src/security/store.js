export const DAY=86400000;
export async function rate(env,key,limit,windowMs,now=Date.now()) {
  const bucket=Math.floor(now/windowMs)*windowMs;
  const row=await env.TG_BOT_DB.prepare('INSERT INTO bot_rate(k,bucket,n) VALUES(?,?,1) ON CONFLICT(k,bucket) DO UPDATE SET n=n+1 WHERE n<? RETURNING n').bind(key,bucket,limit).first();
  return !!row;
}
export async function trustedState(env,uid) {
  return await env.TG_BOT_DB.prepare('SELECT * FROM bot_users WHERE uid=?').bind(uid).first();
}
export async function challenge(env,uid) {
  const nonce=crypto.randomUUID().replaceAll('-','');
  await env.TG_BOT_DB.prepare('INSERT INTO bot_challenges(uid,nonce,expires,attempts) VALUES(?,?,?,0) ON CONFLICT(uid) DO UPDATE SET nonce=excluded.nonce,expires=excluded.expires,attempts=0 WHERE bot_challenges.expires<=?').bind(uid,nonce,Date.now()+900000,Date.now()).run();
  return await env.TG_BOT_DB.prepare('SELECT * FROM bot_challenges WHERE uid=?').bind(uid).first();
}
export async function claimAttempt(env,uid,nonce) {
  return !!await env.TG_BOT_DB.prepare('UPDATE bot_challenges SET attempts=attempts+1 WHERE uid=? AND nonce=? AND expires>? AND attempts<5 RETURNING uid').bind(uid,nonce,Date.now()).first();
}
export async function approve(env,uid,nonce,until=Date.now()+30*DAY) {
  const now=Date.now();
  const result=await env.TG_BOT_DB.batch([
    env.TG_BOT_DB.prepare('INSERT INTO bot_users(uid,verified_until,first_verified) SELECT uid,?,? FROM bot_challenges WHERE uid=? AND nonce=? AND expires>? AND NOT EXISTS (SELECT 1 FROM bot_users WHERE bot_users.uid=bot_challenges.uid AND blocked=1) ON CONFLICT(uid) DO UPDATE SET verified_until=excluded.verified_until,first_verified=CASE WHEN bot_users.first_verified=0 THEN excluded.first_verified ELSE bot_users.first_verified END').bind(until,now,uid,nonce,now),
    env.TG_BOT_DB.prepare('DELETE FROM bot_challenges WHERE uid=? AND nonce=? AND expires>?').bind(uid,nonce,now)
  ]);
  return result[0].meta.changes>0 && result[1].meta.changes>0;
}
