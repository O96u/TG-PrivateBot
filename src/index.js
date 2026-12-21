import {star,watchCommand,pollNodeSeek} from './nodeseek.js';
import {telegram} from './telegram.js';
import {isBlocked,setBlock,getMap} from './database.js';
import {verifyInitData} from './security/init-data.js';
import {verifyTurnstile} from './security/turnstile.js';
import {rate,claimAttempt,approve,trustedState,DAY} from './security/store.js';
import {evidence,duplicateAd,normalizeText} from './security/antispam.js';
import {verifyPage} from './pages/verify.js';
import {miniappAsset} from './pages/miniapp.js';
import {turnstileDiagnostics} from './pages/turnstile-test.js';
import {sendVerificationPrompt} from './security/verification-prompt.js';
import {pictureCallback} from './security/picture.js';
import {enqueue,drain,updateWaitingMessage} from './queue.js';
import {settings,menu,callback,consumeAdminInput,rememberUser,moderate,verificationUntil} from './admin-menu.js';
import {deliverOnce} from './delivery.js';
import {ready,runtimeEnv,webhookSecret,authorized,register} from './runtime.js';
import {startPage} from './pages/start.js';
import {panelPage,installPanel} from './pages/panel.js';
import {initializeDatabase} from './schema.js';
const response=(body,status=200)=>new Response(body,{status,headers:{'Cache-Control':'no-store'}});
const send=(env,chat_id,text,extra={})=>telegram(env,'sendMessage',{chat_id,text,...extra});

async function deliver(env,uid,message_id,key='guest:'+uid+':'+message_id){
  const admin=String(env.ENV_ADMIN_UID);
  await deliverOnce(env,key,'forwardMessage',{chat_id:admin,from_chat_id:uid,message_id},uid,message_id);
}
async function hold(env,uid,m,reason){
  await env.TG_BOT_DB.prepare("INSERT INTO bot_hold(uid,message_id,reason,created,snapshot) VALUES(?,?,?,?,?) ON CONFLICT(uid,message_id) DO UPDATE SET snapshot=excluded.snapshot,reason=excluded.reason,status='held' WHERE bot_hold.status!='releasing'").bind(uid,m.message_id,reason,Date.now(),JSON.stringify({text:(m.text||m.caption||'').slice(0,4000),type:m.photo?'photo':m.document?'document':'message'})).run();
}
async function adminMessage(env,m,admin){
  const cmd=(m.text||'').trim();
  if(await consumeAdminInput(env,m,admin))return;
  if(/^\/(start|settings|help)(?:@\w+)?(?:\s.*)?$/s.test(cmd))return menu(env,admin);
  if(cmd==='/delivery'){const rows=await env.TG_BOT_DB.prepare("SELECT id,status,attempts FROM bot_updates WHERE status IN ('dead','review') ORDER BY id DESC LIMIT 15").all();const holds=await env.TG_BOT_DB.prepare("SELECT id,status FROM bot_hold WHERE status IN ('review','releasing') ORDER BY id DESC LIMIT 15").all();return send(env,admin,[...rows.results.map(r=>'消息 '+r.id+' '+r.status+' '+r.attempts),...holds.results.map(r=>'审核 '+r.id+' '+r.status)].join('\n')||'无异常任务。');}
  if(cmd==='/spam'){
    const rows=await env.TG_BOT_DB.prepare("SELECT id,uid,reason FROM bot_hold WHERE status='held' ORDER BY id DESC LIMIT 15").all();
    return send(env,admin,rows.results.map(r=>r.id+' | '+r.uid+' | '+r.reason).join('\n')||'拦截箱为空。');
  }
  const action=/^\/(release|discard) (\d+)$/.exec(cmd);
  if(action){
    return send(env,admin,await moderate(env,Number(action[2]),action[1]));
  }
  if(cmd==='/stats'){
    const row=await env.TG_BOT_DB.prepare("SELECT COUNT(*) n FROM bot_hold WHERE status='held'").first();
    return send(env,admin,'待审核：'+row.n);
  }
  if(!m.reply_to_message)return menu(env,admin);
  const uid=await getMap(env,m.reply_to_message.message_id);
  if(!uid)return send(env,admin,'未找到用户映射。');
  if(cmd==='/block'||cmd==='/unblock'){await setBlock(env,uid,cmd==='/block');return send(env,admin,'已更新拉黑状态。');}
  if(cmd==='/checkblock')return send(env,admin,await isBlocked(env,uid)?'已屏蔽':'未屏蔽');
  if(cmd==='/trust'){
    await env.TG_BOT_DB.prepare('INSERT INTO bot_users(uid,verified_until,first_verified,trusted) VALUES(?,0,?,1) ON CONFLICT(uid) DO UPDATE SET trusted=1').bind(uid,Date.now()).run();
    return send(env,admin,'已信任。');
  }
  if(cmd==='/untrust'){await env.TG_BOT_DB.prepare('UPDATE bot_users SET trusted=0 WHERE uid=?').bind(uid).run();return send(env,admin,'已取消信任。');}
  if(cmd==='/reset'){
    await env.TG_BOT_DB.batch([env.TG_BOT_DB.prepare('UPDATE bot_users SET trusted=0,verified_until=0 WHERE uid=?').bind(uid),env.TG_BOT_DB.prepare('DELETE FROM bot_challenges WHERE uid=?').bind(uid),env.TG_BOT_DB.prepare('DELETE FROM bot_settings WHERE k=?').bind('picture:'+uid)]);
    return send(env,admin,'已要求重新验证。');
  }
  if(cmd==='/info'){const s=await trustedState(env,uid);return send(env,admin,'UID: '+uid+'\n信任: '+!!s?.trusted+'\n验证有效: '+(Number(s?.verified_until)>Date.now()));}
  if(await isBlocked(env,uid))return send(env,admin,'用户已屏蔽。');
  await deliverOnce(env,'reply:'+m.message_id,'copyMessage',{chat_id:uid,from_chat_id:admin,message_id:m.message_id});
}
async function guest(env,m,uid,replay=false){
  if(await isBlocked(env,uid))return;
  if(!replay&&!await rate(env,'guest:'+uid,15,60000))return;
  await env.TG_BOT_DB.prepare('INSERT OR IGNORE INTO bot_users(uid,verified_until,first_verified) VALUES(?,0,?)').bind(uid,Date.now()).run();
  await rememberUser(env,m,uid);
  const s=await trustedState(env,uid);
  const cfg=await settings(env);
  const isCommand=/^\/start(?:@\w+)?(?:\s|$)/.test((m.text||'').trim());
  if(!s?.trusted&&cfg.mode!=='off'&&!(Number(s?.verified_until)>Date.now())){
    if(replay)return;
    try{await sendVerificationPrompt(env,uid,cfg);}catch(e){console.warn('Verification prompt delivery failed',e?.name||'Error');}
    if(!isCommand&&(m.text||m.caption||m.photo||m.document||m.video||m.audio||m.voice||m.sticker||m.animation||m.video_note||m.contact||m.location||m.venue||m.poll||m.dice))return {awaitingVerification:true};
    return;
  }
  if(isCommand)return send(env,uid,'欢迎，请发送消息与管理员联系。');
  if(!s?.trusted&&cfg.ad){const e=evidence(m);const repeated=await duplicateAd(env,uid,m);if(e.promotion||repeated||cfg.keywords.some(k=>normalizeText(k)&&e.norm.includes(normalizeText(k)))){await hold(env,uid,m,'content_risk');if(replay)await send(env,uid,'验证已通过，首条来信正在等待审核。').catch(()=>{});return;}}
  if(!s.introduced){
    await deliverOnce(env,'profile:'+uid,'sendMessage',{chat_id:String(env.ENV_ADMIN_UID),text:'新用户资料\n昵称：'+[m.from.first_name,m.from.last_name].filter(Boolean).join(' ')+'\nUID：'+uid,reply_markup:{inline_keyboard:[[{text:'拉黑',callback_data:'block:'+uid},{text:'信任',callback_data:'trust:'+uid},{text:'用户详情',callback_data:'user:'+uid}]]}},uid,null);
    await env.TG_BOT_DB.prepare('UPDATE bot_users SET introduced=1 WHERE uid=?').bind(uid).run();
  }
  await deliver(env,uid,m.message_id);
  if(replay)await send(env,uid,'✅ 验证通过，首条来信已发送，请耐心等待回复。').catch(()=>{});
}
async function processUpdate(env,update,{replay=false}={}){
  const admin=String(env.ENV_ADMIN_UID);
  if(update.callback_query){const q=update.callback_query;if(String(q.from?.id)===admin&&String(q.message?.chat?.id)===admin)await (q.data?.startsWith('star:')?star(env,'',q):callback(env,q));else if(String(q.data||'').startsWith('pic:'))await pictureCallback(env,q,await settings(env));return;}
  const m=update.message||update.edited_message;
  if(m?.chat?.type!=='private'||!m.from||m.from.is_bot||String(m.from.id)!==String(m.chat.id))return;
  const uid=String(m.from.id);
  if(update.edited_message){
    if(uid===admin||await isBlocked(env,uid))return;
    await updateWaitingMessage(env,m);
    const map=await env.TG_BOT_DB.prepare('SELECT admin_msg_id FROM bot_map WHERE user_id=? AND source_msg_id=?').bind(uid,m.message_id).all();
    const s=await trustedState(env,uid);
    const cfg=await settings(env);
    if(!map.results.length||!(cfg.mode==='off'||s?.trusted||Number(s?.verified_until)>Date.now()))return;
    if(!s?.trusted&&cfg.ad&&(evidence(m).promotion||cfg.keywords.some(k=>normalizeText(k)&&evidence(m).norm.includes(normalizeText(k))))){
      await hold(env,uid,m,'edited_risk');
      for(const row of map.results){try{await telegram(env,'deleteMessage',{chat_id:admin,message_id:Number(row.admin_msg_id)});}catch{}}
      return;
    }
    if(map.results.length&&(cfg.mode==='off'||s?.trusted||Number(s?.verified_until)>Date.now()))await deliver(env,uid,m.message_id,'edit:'+update.update_id);
    return;
  }
  if(/^\/start(?:@\w+)?(?:\s|$)/.test((m.text||'').trim())){try{await installPanel(env,uid);}catch{}}
  if(uid===admin&&/^\/star(?:@\w+)?(?:\s|$)/i.test(m.text||''))return star(env,m.text.replace(/^\/star(?:@\w+)?/i,'').trim());
  if(uid===admin&&m.text&&m.reply_to_message?.from?.is_bot&&String(m.reply_to_message.from.id)===env.ENV_BOT_TOKEN.split(':')[0]){
    const prompt=m.reply_to_message.text;
    if(prompt==='⭐ 添加关键词（逗号分隔）'||prompt==='⭐ 删除关键词（逗号分隔）')
      return star(env,(prompt.includes('删除')?'del ':'add ')+m.text);
  }
  if(uid===admin&&/^\/ns(?:@\w+)?(?:\s|$)/i.test(m.text||''))return watchCommand(env,m.text);
  if(uid===admin)return adminMessage(env,m,admin);return guest(env,m,uid,replay);
}
export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url),path=url.pathname;
    if(path.startsWith('/miniapp/'))return miniappAsset(request);
    if(path==='/start')return startPage(request,env);
    if(path==='/'&&request.method==='GET')return Response.redirect(new URL('/start',url),302);
    if(path==='/endpoint'){
      if(request.method!=='POST')return response('Method not allowed',405);
      const supplied=request.headers.get('X-Telegram-Bot-Api-Secret-Token');
      if(!supplied||(env.ENV_BOT_SECRET&&supplied!==env.ENV_BOT_SECRET))return response('Forbidden',403);
    }
    if(!['/endpoint','/verify','/panel','/turnstile-test','/registerWebhook','/unRegisterWebhook'].includes(path))return response('Not found',404);
    if(!ready(env))return response('Not configured',503);
    try{
      if(path==='/registerWebhook'||path==='/unRegisterWebhook'){
        if(request.method!=='POST')return response('Method not allowed',405);
        if(!authorized(env,request))return response('Forbidden',403);
        if(path==='/registerWebhook'){await initializeDatabase(env);await register(env,request);}else await telegram(env,'deleteWebhook',{drop_pending_updates:false});
        return response('OK');
      }
      if(path==='/endpoint'){const secret=await webhookSecret(env);if(!secret||request.headers.get('X-Telegram-Bot-Api-Secret-Token')!==secret)return response('Forbidden',403);}
      env=await runtimeEnv(env);
      if(path==='/turnstile-test')return request.method==='GET'?turnstileDiagnostics(env,request):response('Method not allowed',405);
      if(path==='/panel'){const result=await panelPage(request,env);if(request.method==='POST'&&result.ok&&ctx)ctx.waitUntil(drain(env,processUpdate));return result;}
      if(path==='/verify'){
        const cfg=await settings(env);if(!cfg.turnstile||!cfg.turnstileAvailable)return response('Verification unavailable',503);
        if(request.method==='GET')return verifyPage(env,url.searchParams.get('nonce')||'');
        if(request.method!=='POST')return response('Method not allowed',405);
        if(!await rate(env,'verify-ip:'+(request.headers.get('CF-Connecting-IP')||'unknown'),30,60000))return response('Too many requests',429);
        const {initData,nonce,token,ticket,action}=await request.json();
        if(ticket!==undefined||action!==undefined)return response('Telegram Mini App only',403);
        const uid=await verifyInitData(initData,env.ENV_BOT_TOKEN);
        if(!uid||typeof nonce!=='string'||!/^[a-f0-9]{32}$/.test(nonce)||await isBlocked(env,uid))return response('Forbidden',403);
        if(typeof token!=='string'||!token||token.length>2048)return response('Invalid token',400);
        if(!await claimAttempt(env,uid,nonce))return response('Invalid challenge',403);
        if(!await verifyTurnstile(env,token,nonce))return response('Verification failed',403);
        if(!await approve(env,uid,nonce,verificationUntil(cfg)))return response('Expired challenge',403);
        if(ctx)ctx.waitUntil(drain(env,processUpdate));
        return response('OK');
      }
      const update=await request.json();
      if(!Number.isSafeInteger(update.update_id))return response('Bad update',400);
      await enqueue(env,update);
      if(ctx)ctx.waitUntil(drain(env,processUpdate));
      return response('OK');
    }catch(e){console.warn('Worker request failed',path,e?.name||'Error');return response('Processing failed',500);}
  },
  async scheduled(event,env){
    if(!ready(env))return;
    env=await runtimeEnv(env);
    await Promise.all([drain(env,processUpdate),pollNodeSeek(env).catch(e=>console.warn('NodeSeek poll failed',e.name))]);
    if(new Date().getUTCHours()!==3||new Date().getUTCMinutes()!==0)return;
    const now=Date.now();
    await env.TG_BOT_DB.batch([
      env.TG_BOT_DB.prepare("DELETE FROM bot_updates WHERE status='done' AND created<?").bind(now-7*DAY),
      env.TG_BOT_DB.prepare('DELETE FROM bot_challenges WHERE expires<?').bind(now),
      env.TG_BOT_DB.prepare('DELETE FROM bot_rate WHERE bucket<?').bind(now-2*DAY),
      env.TG_BOT_DB.prepare("DELETE FROM bot_settings WHERE k LIKE 'picture:%' AND json_valid(v) AND json_extract(v,'$.expires')<?").bind(now),
      env.TG_BOT_DB.prepare('DELETE FROM bot_hold WHERE created<?').bind(now-30*DAY),
      env.TG_BOT_DB.prepare('DELETE FROM bot_fingerprints WHERE seen<?').bind(now-2*DAY),
      env.TG_BOT_DB.prepare("DELETE FROM bot_delivery WHERE status='done' AND created<?").bind(now-30*DAY)
    ]);
  }
};
