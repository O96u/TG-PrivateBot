import {telegram} from '../telegram.js';
import {rate,challenge} from './store.js';
export async function sendTurnstilePrompt(env,uid,cfg){
 if(!cfg.turnstileAvailable){if(await rate(env,'prompt:'+uid,2,60000))await telegram(env,'sendMessage',{chat_id:uid,text:'安全验证暂不可用，请联系管理员。'});return false;}
 if(!await rate(env,'prompt:'+uid,2,60000))return false;
 const c=await challenge(env,uid);
 const url=new URL('/verify',env.ENV_PUBLIC_URL);url.searchParams.set('nonce',c.nonce);
 await telegram(env,'sendMessage',{chat_id:uid,text:'为防止广告骚扰，请完成一次安全验证，通过后即可正常聊天。',reply_markup:{inline_keyboard:[[{text:'开始安全验证',web_app:{url:url.href}}]]}});
 return true;
}
