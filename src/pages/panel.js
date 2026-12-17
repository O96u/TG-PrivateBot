import {telegram} from '../telegram.js';
import {miniappPage} from './miniapp.js';
import {verifyInitData} from '../security/init-data.js';
import {trustedState,rate} from '../security/store.js';
import {settings,menu} from '../admin-menu.js';
import {sendTurnstilePrompt} from '../security/verification-prompt.js';
import {promptPicture} from '../security/picture.js';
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
 const s=await trustedState(env,uid),c=await settings(env);
 const needsVerification=!admin&&!s?.blocked&&!s?.trusted&&c.mode!=='off'&&!(Number(s?.verified_until)>Date.now());
 if(body.action==='verify'){if(!needsVerification||!s)return json({},403);if(c.mode==='picture')await promptPicture(env,uid);else if(!await sendTurnstilePrompt(env,uid,c))return json({error:'验证暂不可用或请求过于频繁'},429);return json({ok:true});}
 if(body.action!=='status')return json({},400);
 return json({admin,needsVerification,message:admin?'管理员 · 已登录':s?.blocked?'当前无法联系管理员':s?.trusted||c.mode==='off'||Number(s?.verified_until)>Date.now()?'已通过验证，可以正常发送消息。':'尚未验证，请返回聊天完成安全验证。'});
}
