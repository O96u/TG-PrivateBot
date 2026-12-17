export async function enqueue(env,update){
  await env.TG_BOT_DB.prepare('INSERT OR IGNORE INTO bot_updates(id,created,payload) VALUES(?,?,?)').bind(update.update_id,Date.now(),JSON.stringify(update)).run();
}
export async function drain(env,process){
  const db=env.TG_BOT_DB;
  await db.prepare("UPDATE bot_updates SET status='review' WHERE status='running' AND lease<?").bind(Date.now()).run();
  for(let i=0;i<5;i++){
    const now=Date.now(),row=await db.prepare("UPDATE bot_updates SET status='running',attempts=attempts+1,lease=? WHERE id=(SELECT id FROM bot_updates WHERE status='pending' AND retry_at<=? ORDER BY id LIMIT 1) AND NOT EXISTS(SELECT 1 FROM bot_updates WHERE status='running') RETURNING *").bind(now+120000,now).first();
    if(!row)return;
    try{await process(env,JSON.parse(row.payload));await db.prepare("UPDATE bot_updates SET status='done',payload='' WHERE id=? AND status='running'").bind(row.id).run();}
    catch(e){const retry=e.retryable&&row.attempts<5;const status=retry?'pending':e.uncertain?'review':'dead';await db.prepare("UPDATE bot_updates SET status=?,retry_at=? WHERE id=? AND status='running'").bind(status,now+Math.max(30,e.retryAfter||0)*1000,row.id).run();}
  }
}
