import {telegram} from '../telegram.js';
import {rate,challenge} from './store.js';
import {browserLink} from './browser-ticket.js';
export async function sendTurnstilePrompt(env,uid,cfg){
 if(!cfg.turnstileAvailable){if(await rate(env,'prompt:'+uid,2,60000))await telegram(env,'sendMessage',{chat_id:uid,text:'安全验证暂不可用，请联系管理员。'});return;}
 if(!await rate(env,'prompt:'+uid,2,60000))return;
 const c=await challenge(env,uid);
 const url=new URL('/verify',env.ENV_PUBLIC_URL);url.searchParams.set('nonce',c.nonce);
 await telegram(env,'sendMessage',{chat_id:uid,text:'请完成一次安全验证。若小程序无法加载，可使用浏览器验证；通过后重新发送消息。请勿转发验证链接。',reply_markup:{inline_keyboard:[[{text:'开始安全验证',web_app:{url:url.href}}],[{text:'浏览器验证（备用）',url:await browserLink(env,uid,c)}]]}});
}
