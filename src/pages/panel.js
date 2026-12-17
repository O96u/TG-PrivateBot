import {telegram} from '../telegram.js';
import {miniappPage} from './miniapp.js';
import {verifyInitData} from '../security/init-data.js';
import {trustedState,rate,challenge} from '../security/store.js';
import {settings,menu} from '../admin-menu.js';
import {createPicture,answerPicture} from '../security/picture.js';
export async function installPanel(env,uid){const url=new URL('/panel',env.ENV_PUBLIC_URL);if(url.protocol!=='https:')return;await telegram(env,'setChatMenuButton',{chat_id:Number(uid),menu_button:{type:'web_app',text:'个人面板',web_app:{url:url.href}}});}
export async function panelPage(request,env){
 const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'"};
 if(request.method==='GET')return miniappPage('panel');
 const json=(v,status=200)=>Response.json(v,{status,headers});
 if(request.method!=='POST')return json({},405);
 let body;try{body=await request.json();}catch{return json({},400);}
 const uid=await verifyInitData(body?.initData,env.ENV_BOT_TOKEN);if(!uid)return json({},403);
 if(!await rate(env,'panel:'+uid,10,60000))return json({},429);
 const admin=uid===String(env.ENV_ADMIN_UID);
 if(body.action==='menu'){if(!admin)return json({},403);await menu(env,uid);return json({ok:true});}
 if(!['status','picture-answer','picture-new'].includes(body.action))return json({},400);
 let s=await trustedState(env,uid);const c=await settings(env);
 const needsVerification=!admin&&!s?.blocked&&!s?.trusted&&c.mode!=='off'&&!(Number(s?.verified_until)>Date.now());
 if(!needsVerification){
   if(body.action!=='status')return json({},403);
   return json({admin,blocked:!!s?.blocked,needsVerification:false,message:admin?'管理员 · 已登录':s?.blocked?'当前无法联系管理员':c.mode==='off'?'可以正常发送消息。':'已通过验证，可以正常发送消息。'});
 }
 // A signed Mini App user may open the panel before sending any chat message.
 if(!s){await env.TG_BOT_DB.prepare('INSERT OR IGNORE INTO bot_users(uid,verified_until,first_verified) VALUES(?,0,?)').bind(uid,Date.now()).run();s=await trustedState(env,uid);if(s?.blocked)return json({admin:false,blocked:true,needsVerification:false,message:'当前无法联系管理员'});}
 if(c.mode==='turnstile'){
   if(body.action!=='status')return json({},403);
   if(!c.turnstileAvailable)return json({admin:false,needsVerification:true,message:'安全验证暂不可用，请联系管理员。'});
   const q=await challenge(env,uid);
   if(!q||q.attempts>=5)return json({admin:false,needsVerification:true,message:'验证次数已用完，请在当前挑战过期后重试。'});
   return json({admin:false,needsVerification:true,message:'请完成安全验证。',verification:{mode:'turnstile',siteKey:env.TURNSTILE_SITE_KEY,nonce:q.nonce}});
 }
 if(c.mode!=='picture')return json({},403);
 if(body.action==='picture-answer'){
   const outcome=await answerPicture(env,uid,body.nonce,body.index,c);
   if(outcome==='blocked')return json({},403);
   if(outcome==='correct')return json({admin:false,needsVerification:false,message:'验证成功，可以正常发送消息。'});
   return json({admin:false,needsVerification:true,message:outcome==='wrong'?'答案错误，请换一题。':'题目已失效，请换一题。',verification:{mode:'picture',retry:true}});
 }
 const q=await createPicture(env,uid);
 if(!q)return json({admin:false,needsVerification:true,message:'出题次数过多，请稍后重试。',verification:{mode:'picture',retry:true}});
 let binary='';for(let i=0;i<q.image.length;i+=8192)binary+=String.fromCharCode(...q.image.subarray(i,i+8192));
 return json({admin:false,needsVerification:true,message:'请选择图片中的水果。',verification:{mode:'picture',nonce:q.nonce,options:q.options,image:'data:image/png;base64,'+btoa(binary)}});

}
