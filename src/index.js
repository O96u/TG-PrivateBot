import {telegram} from './telegram.js';
import {isBlocked,setBlock,getMap} from './database.js';
import {verifyInitData} from './security/init-data.js';
import {verifyTurnstile} from './security/turnstile.js';
import {rate,challenge,claimAttempt,approve,trustedState,DAY} from './security/store.js';
import {hasExternalLink,casListed} from './security/antispam.js';
import {verifyPage} from './pages/verify.js';
const response=(body,status=200)=>new Response(body,{status,headers:{'Cache-Control':'no-store'}});
const send=(env,chat_id,text,extra={})=>telegram(env,'sendMessage',{chat_id,text,...extra});
function ready(env){try{return !!(env.ENV_BOT_TOKEN&&env.ENV_BOT_SECRET&&env.ENV_ADMIN_UID&&env.TG_BOT_DB&&env.TURNSTILE_SITE_KEY&&env.TURNSTILE_SECRET_KEY&&new URL(env.ENV_PUBLIC_URL).protocol==='https:');}catch{return false;}}
async function deliver(env,uid,message_id){
  const admin=String(env.ENV_ADMIN_UID);
  const m=await telegram(env,'forwardMessage',{chat_id:admin,from_chat_id:uid,message_id});
  await env.TG_BOT_DB.prepare('INSERT OR REPLACE INTO msg_map(admin_msg_id,user_id) VALUES(?,?)').bind(String(m.message_id),uid).run();
}
async function hold(env,uid,m,reason){
  await env.TG_BOT_DB.prepare('INSERT OR IGNORE INTO bot_hold(uid,message_id,reason,created) VALUES(?,?,?,?)').bind(uid,m.message_id,reason,Date.now()).run();
}
async function adminMessage(env,m,admin){
  const cmd=(m.text||'').trim();
  if(cmd==='/spam'){
    const rows=await env.TG_BOT_DB.prepare("SELECT id,uid,reason FROM bot_hold WHERE status='held' ORDER BY id DESC LIMIT 15").all();
    return send(env,admin,rows.results.map(r=>r.id+' | '+r.uid+' | '+r.reason).join('\n')||'拦截箱为空。');
  }
  const action=/^\/(release|discard) (\d+)$/.exec(cmd);
  if(action){
    const id=Number(action[2]);
    if(action[1]==='discard'){
      await env.TG_BOT_DB.prepare("UPDATE bot_hold SET status='discarded' WHERE id=? AND status='held'").bind(id).run();
      return send(env,admin,'已处理。');
    }
    const row=await env.TG_BOT_DB.prepare("UPDATE bot_hold SET status='releasing' WHERE id=? AND status='held' RETURNING *").bind(id).first();
    if(!row)return send(env,admin,'记录不可用。');
    try{if(await isBlocked(env,row.uid))throw Error('blocked');await deliver(env,row.uid,row.message_id);}
    catch{await env.TG_BOT_DB.prepare("UPDATE bot_hold SET status='review' WHERE id=?").bind(id).run();return send(env,admin,'补发失败或状态不确定，请人工核对。');}
    await env.TG_BOT_DB.prepare("UPDATE bot_hold SET status='released' WHERE id=?").bind(id).run();
    return send(env,admin,'已补发。');
  }
  if(cmd==='/stats'){
    const row=await env.TG_BOT_DB.prepare("SELECT COUNT(*) n FROM bot_hold WHERE status='held'").first();
    return send(env,admin,'待审核：'+row.n);
  }
  if(!m.reply_to_message||cmd==='/start')return send(env,admin,'引用用户消息回复或 /block /unblock /checkblock /trust /untrust /reset /info。\n/spam 拦截箱；/release ID 补发；/discard ID 丢弃；/stats 统计。');
  const uid=await getMap(env,m.reply_to_message.message_id);
  if(!uid)return send(env,admin,'未找到用户映射。');
  if(cmd==='/block'||cmd==='/unblock'){await setBlock(env,uid,cmd==='/block');return send(env,admin,'已更新拉黑状态。');}
  if(cmd==='/checkblock')return send(env,admin,await isBlocked(env,uid)?'已屏蔽':'未屏蔽');
  if(cmd==='/trust'){
    await env.TG_BOT_DB.prepare('INSERT INTO bot_users(uid,verified_until,first_verified,trusted) VALUES(?,0,?,1) ON CONFLICT(uid) DO UPDATE SET trusted=1').bind(uid,Date.now()).run();
    return send(env,admin,'已信任。');
  }
  if(cmd==='/untrust'||cmd==='/reset'){
    await env.TG_BOT_DB.batch([env.TG_BOT_DB.prepare('UPDATE bot_users SET trusted=0,verified_until=0 WHERE uid=?').bind(uid),env.TG_BOT_DB.prepare('DELETE FROM bot_challenges WHERE uid=?').bind(uid)]);
    return send(env,admin,'已要求重新验证。');
  }
  if(cmd==='/info'){const s=await trustedState(env,uid);return send(env,admin,'UID: '+uid+'\n信任: '+!!s?.trusted+'\n验证有效: '+(Number(s?.verified_until)>Date.now()));}
  if(await isBlocked(env,uid))return send(env,admin,'用户已屏蔽。');
  await telegram(env,'copyMessage',{chat_id:uid,from_chat_id:admin,message_id:m.message_id});
}
async function guest(env,m,uid){
  if(await isBlocked(env,uid))return;
  if(!await rate(env,'guest:'+uid,15,60000))return;
  const s=await trustedState(env,uid);
  if(!s?.trusted && await casListed(env,uid)){await hold(env,uid,m,'cas');return;}
  if(!s?.trusted && !(Number(s?.verified_until)>Date.now())){
    if(!await rate(env,'prompt:'+uid,2,60000))return;
    const c=await challenge(env,uid);
    const url=new URL('/verify',env.ENV_PUBLIC_URL);url.searchParams.set('nonce',c.nonce);
    return send(env,uid,'请先完成安全验证，之后重新发送你的消息。',{reply_markup:{inline_keyboard:[[{text:'开始安全验证',web_app:{url:url.href}}]]}});
  }
  if(m.text==='/start')return send(env,uid,'验证已通过，请发送消息。');
  if(!s?.trusted && (Date.now()-s.first_verified<DAY) && hasExternalLink(m)){await hold(env,uid,m,'probation_link');return;}
  const first=await env.TG_BOT_DB.prepare('SELECT user_id FROM user_first WHERE user_id=?').bind(uid).first();
  if(!first){
    const card=await send(env,String(env.ENV_ADMIN_UID),'新用户资料\n昵称：'+[m.from.first_name,m.from.last_name].filter(Boolean).join(' ')+'\n用户名：'+(m.from.username?'@'+m.from.username:'无')+'\nUID：'+uid);
    await env.TG_BOT_DB.batch([env.TG_BOT_DB.prepare('INSERT OR IGNORE INTO user_first(user_id) VALUES(?)').bind(uid),env.TG_BOT_DB.prepare('INSERT OR REPLACE INTO msg_map(admin_msg_id,user_id) VALUES(?,?)').bind(String(card.message_id),uid)]);
  }
  const fraud=await env.TG_BOT_DB.prepare('SELECT user_id FROM fraud WHERE user_id=?').bind(uid).first();
  if(fraud)await hold(env,uid,m,'local_fraud');else await deliver(env,uid,m.message_id);
}
export default {
  async fetch(request,env){
    const url=new URL(request.url),path=url.pathname;
    if(path==='/endpoint'){
      if(request.method!=='POST')return response('Method not allowed',405);
      if(!env.ENV_BOT_SECRET||request.headers.get('X-Telegram-Bot-Api-Secret-Token')!==env.ENV_BOT_SECRET)return response('Forbidden',403);
    }
    if(!['/endpoint','/verify','/registerWebhook','/unRegisterWebhook'].includes(path))return response('Not found',404);
    if(!ready(env))return response('Not configured',503);
    try{
      if(path==='/verify'){
        if(request.method==='GET')return verifyPage(env,url.searchParams.get('nonce')||'');
        if(request.method!=='POST')return response('Method not allowed',405);
        if(!await rate(env,'verify-ip:'+(request.headers.get('CF-Connecting-IP')||'unknown'),30,60000))return response('Too many requests',429);
        const {initData,nonce,token}=await request.json();
        const uid=await verifyInitData(initData,env.ENV_BOT_TOKEN);
        if(!uid||typeof nonce!=='string'||!/^[a-f0-9]{32}$/.test(nonce)||await isBlocked(env,uid))return response('Forbidden',403);
        if(!await claimAttempt(env,uid,nonce))return response('Invalid challenge',403);
        if(!await verifyTurnstile(env,token,nonce))return response('Verification failed',403);
        if(!await approve(env,uid,nonce))return response('Expired challenge',403);
        try{await send(env,uid,'安全验证通过，请发送消息。');}catch{}
        return response('OK');
      }
      if(path!=='/endpoint'){
        if(request.method!=='POST')return response('Method not allowed',405);
        if(!env.ENV_CONTROL_TOKEN||request.headers.get('Authorization')!=='Bearer '+env.ENV_CONTROL_TOKEN)return response('Forbidden',403);
        await telegram(env,path==='/registerWebhook'?'setWebhook':'deleteWebhook',path==='/registerWebhook'?{url:new URL('/endpoint',env.ENV_PUBLIC_URL).href,secret_token:env.ENV_BOT_SECRET,allowed_updates:['message'],max_connections:1}:{drop_pending_updates:false});
        return response('OK');
      }
      const update=await request.json(),m=update.message;
      if(!Number.isSafeInteger(update.update_id)||m?.chat?.type!=='private'||!m.from||m.from.is_bot||String(m.from.id)!==String(m.chat.id))return response('OK');
      const claimed=await env.TG_BOT_DB.prepare('INSERT OR IGNORE INTO bot_updates(id,created) VALUES(?,?) RETURNING id').bind(update.update_id,Date.now()).first();
      if(!claimed)return response('OK');
      try{const uid=String(m.from.id),admin=String(env.ENV_ADMIN_UID);if(uid===admin)await adminMessage(env,m,admin);else await guest(env,m,uid);}
      catch{console.error('Update processing failed; check delivery manually',update.update_id);}
      return response('OK');
    }catch{return response('Processing failed',500);}
  },
  async scheduled(event,env){
    const now=Date.now();
    await env.TG_BOT_DB.batch([
      env.TG_BOT_DB.prepare('DELETE FROM bot_updates WHERE created<?').bind(now-7*DAY),
      env.TG_BOT_DB.prepare('DELETE FROM bot_challenges WHERE expires<?').bind(now),
      env.TG_BOT_DB.prepare('DELETE FROM bot_rate WHERE bucket<?').bind(Math.floor((now-2*DAY)/60000)),
      env.TG_BOT_DB.prepare('DELETE FROM bot_cas WHERE expires<?').bind(now),
      env.TG_BOT_DB.prepare('DELETE FROM bot_hold WHERE created<?').bind(now-30*DAY)
    ]);
  }
};
