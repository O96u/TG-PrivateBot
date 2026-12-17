import {telegram} from '../telegram.js';
import {rate} from './store.js';
export async function sendVerificationPrompt(env,uid,cfg){
 if(!await rate(env,'prompt:'+uid,2,60000))return false;
 if(cfg.mode==='turnstile'&&!cfg.turnstileAvailable){await telegram(env,'sendMessage',{chat_id:uid,text:'安全验证暂不可用，请稍后再试。'});return false;}
 const url=new URL('/panel',env.ENV_PUBLIC_URL);url.searchParams.set('from','chat');
 await telegram(env,'sendMessage',{chat_id:uid,text:'为防止广告骚扰，请完成一次安全验证。首条来信暂存 15 分钟，通过后自动检查并发送。',reply_markup:{inline_keyboard:[[{text:'开始安全验证',web_app:{url:url.href}}]]}});
 return true;
}
