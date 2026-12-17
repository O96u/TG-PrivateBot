import {telegram} from './telegram.js';
import {setBlock} from './database.js';
import {turnstileAvailable,turnstileRequested} from './runtime.js';
export async function settings(env){
  const rows=await env.TG_BOT_DB.prepare('SELECT k,v FROM bot_settings').all();
  const o=Object.fromEntries(rows.results.map(r=>[r.k,r.v]));
  const available=turnstileAvailable(env), requested=turnstileRequested(env);
  const mode=o.verification==='off'?'off':o.verification==='picture'?'picture':requested?'turnstile':'picture';
  return {mode,turnstile:mode==='turnstile',turnstileAvailable:available};
}
export async function menu(env,admin){
  const c=await settings(env);
  return telegram(env,'sendMessage',{chat_id:admin,text:'🛡 管理中心\n人机验证：'+(c.mode==='off'?'关闭':c.mode==='picture'?'图片验证':c.turnstileAvailable?'Turnstile':'Turnstile 配置不完整')+'\n引用用户消息回复。',reply_markup:{inline_keyboard:[[{text:'拦截箱',callback_data:'holds'},{text:'统计',callback_data:'stats'}],[{text:'自动验证',callback_data:'verify:auto'},{text:'图片验证',callback_data:'verify:picture'}],[{text:'关闭验证',callback_data:'verify:off'}],[{text:'刷新',callback_data:'menu'}]]}});
}
export async function callback(env,q){
  const admin=String(env.ENV_ADMIN_UID),d=q.data||'';
  if(String(q.from?.id)!==admin||String(q.message?.chat?.id)!==admin)return;
  await telegram(env,'answerCallbackQuery',{callback_query_id:q.id}).catch(()=>{});
  const send=text=>telegram(env,'sendMessage',{chat_id:admin,text});
  if(d==='menu')return menu(env,admin);
  if(d==='stats'){const r=await env.TG_BOT_DB.prepare('SELECT status,COUNT(*) n FROM bot_updates GROUP BY status').all();return send(r.results.map(x=>x.status+': '+x.n).join('\n')||'暂无记录');}
  if(d==='holds'){const r=await env.TG_BOT_DB.prepare("SELECT id,uid,reason,snapshot FROM bot_hold WHERE status='held' ORDER BY id DESC LIMIT 5").all();return send(r.results.map(x=>x.id+' '+x.uid+' '+x.reason+' '+x.snapshot.slice(0,180)).join('\n')||'暂无拦截');}
  if(['verify:auto','verify:picture','verify:off'].includes(d)){const mode=d.split(':')[1];await env.TG_BOT_DB.prepare('INSERT INTO bot_settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind('verification',mode).run();return menu(env,admin);}
  const action=/^(block|unblock|trust):(\d+)$/.exec(d);
  if(action){const [,a,uid]=action;if(a==='trust')await env.TG_BOT_DB.prepare('INSERT INTO bot_users(uid,verified_until,first_verified,trusted) VALUES(?,0,?,1) ON CONFLICT(uid) DO UPDATE SET trusted=1').bind(uid,Date.now()).run();else await setBlock(env,uid,a==='block');return send('已更新用户 '+uid);}
}
