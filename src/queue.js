const TTL=15*60*1000;
const jsonExpr=alias=>"CASE WHEN json_valid("+alias+".payload) THEN "+alias+".payload ELSE '{}' END";
const uidExpr=alias=>"CAST(json_extract("+jsonExpr(alias)+",'$.message.from.id') AS TEXT)";
export async function enqueue(env,update){
 const clean={...update};delete clean._verifiedReplay;
 await env.TG_BOT_DB.prepare('INSERT OR IGNORE INTO bot_updates(id,created,payload) VALUES(?,?,?)').bind(update.update_id,Date.now(),JSON.stringify(clean)).run();
}
// Reuse the durable queue: one first message per visitor, for at most 15 minutes.
export async function promoteVerified(env,now=Date.now()){
 const db=env.TG_BOT_DB,uid=uidExpr('bot_updates');
 await db.prepare("UPDATE bot_updates SET status='done',payload='' WHERE status='awaiting_verification' AND (created<=? OR EXISTS(SELECT 1 FROM bot_users u WHERE u.uid="+uid+" AND u.blocked=1))").bind(now-TTL).run();
 await db.prepare("UPDATE bot_updates SET status='pending',retry_at=0,payload=json_set(payload,'$._verifiedReplay',1) WHERE status='awaiting_verification' AND created>? AND EXISTS(SELECT 1 FROM bot_users u WHERE u.uid="+uid+" AND u.blocked=0 AND (u.trusted=1 OR u.verified_until>? OR EXISTS(SELECT 1 FROM bot_settings WHERE k='verification' AND v='off')))").bind(now-TTL,now).run();
}
export async function updateWaitingMessage(env,m){
 const p=jsonExpr('bot_updates');
 await env.TG_BOT_DB.prepare("UPDATE bot_updates SET payload=json_set(payload,'$.message',json(?)) WHERE status IN ('awaiting_verification','pending') AND "+uidExpr('bot_updates')+"=? AND json_extract("+p+",'$.message.message_id')=? AND (status='awaiting_verification' OR json_extract("+p+",'$._verifiedReplay')=1)").bind(JSON.stringify(m),String(m.from.id),m.message_id).run();
}
export async function drain(env,process){
 const db=env.TG_BOT_DB;
 await db.prepare("UPDATE bot_updates SET status='review' WHERE status='running' AND lease<?").bind(Date.now()).run();
 await promoteVerified(env);
 for(let i=0;i<5;i++){
  const now=Date.now(),row=await db.prepare("UPDATE bot_updates SET status='running',attempts=attempts+1,lease=? WHERE id=(SELECT id FROM bot_updates WHERE status='pending' AND retry_at<=? ORDER BY CASE WHEN json_extract("+jsonExpr('bot_updates')+",'$._verifiedReplay')=1 THEN 1 ELSE 0 END,id LIMIT 1) AND NOT EXISTS(SELECT 1 FROM bot_updates WHERE status='running') RETURNING *").bind(now+120000,now).first();
  if(!row)return;
  try{
   const update=JSON.parse(row.payload),replay=update._verifiedReplay===1;
   const result=replay&&row.created<=now-TTL?undefined:await process(env,update,{replay});
   if(result?.awaitingVerification&&!replay&&row.created>now-TTL){
    const exists="EXISTS(SELECT 1 FROM bot_updates q WHERE q.status='awaiting_verification' AND "+uidExpr('q')+"=?)";
    await db.prepare("UPDATE bot_updates SET status=CASE WHEN "+exists+" THEN 'done' ELSE 'awaiting_verification' END,payload=CASE WHEN "+exists+" THEN '' ELSE payload END WHERE id=? AND status='running'").bind(String(update.message.from.id),String(update.message.from.id),row.id).run();
   }else await db.prepare("UPDATE bot_updates SET status='done',payload='' WHERE id=? AND status='running'").bind(row.id).run();
  }catch(e){const retry=e.retryable&&row.attempts<5;const status=retry?'pending':e.uncertain?'review':'dead';await db.prepare("UPDATE bot_updates SET status=?,retry_at=? WHERE id=? AND status='running'").bind(status,now+Math.max(30,e.retryAfter||0)*1000,row.id).run();}
 }
}
