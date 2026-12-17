import {telegram,TelegramError} from './telegram.js';
export async function deliverOnce(env,key,method,body,uid=null,source=null){
  const db=env.TG_BOT_DB;
  const claim=await db.prepare("INSERT OR IGNORE INTO bot_delivery(k,status,created) VALUES(?,'sending',?) RETURNING k").bind(key,Date.now()).first();
  if(!claim){const old=await db.prepare('SELECT status,result_id FROM bot_delivery WHERE k=?').bind(key).first();if(old?.status==='done')return {message_id:old.result_id};throw new TelegramError('Delivery requires review',false,true);}
  let result;
  try{result=await telegram(env,method,body);}catch(e){
    if(e.retryable)await db.prepare('DELETE FROM bot_delivery WHERE k=?').bind(key).run();
    else await db.prepare("UPDATE bot_delivery SET status=? WHERE k=?").bind(e.uncertain?'review':'failed',key).run();
    throw e;
  }
  const writes=[db.prepare("UPDATE bot_delivery SET status='done',result_id=? WHERE k=?").bind(result.message_id,key)];
  if(uid)writes.push(db.prepare('INSERT OR REPLACE INTO bot_map(admin_msg_id,user_id,source_msg_id) VALUES(?,?,?)').bind(String(result.message_id),uid,source));
  await db.batch(writes);return result;
}
