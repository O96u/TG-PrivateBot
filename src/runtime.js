import {telegram} from './telegram.js';
import {unseal} from './security/secrets.js';
export function ready(env){return !!(env.ENV_BOT_TOKEN&&/^[1-9]\d{0,19}$/.test(String(env.ENV_ADMIN_UID||''))&&env.TG_BOT_DB);}
export function turnstileAvailable(env){try{return !!(env.TURNSTILE_SITE_KEY&&env.TURNSTILE_SECRET_KEY&&new URL(env.ENV_PUBLIC_URL).protocol==='https:');}catch{return false;}}
export function turnstileRequested(env){return !!(env.TURNSTILE_SITE_KEY||env.TURNSTILE_SECRET_KEY);}
async function get(env,k){return (await env.TG_BOT_DB.prepare('SELECT v FROM bot_settings WHERE k=?').bind(k).first())?.v;}
export async function runtimeEnv(env){
  const origin=env.ENV_PUBLIC_URL||await get(env,'runtime_origin');
  const envPair=!!(env.TURNSTILE_SITE_KEY||env.TURNSTILE_SECRET_KEY);
  const site=envPair?env.TURNSTILE_SITE_KEY:await get(env,'turnstile_site');
  const saved=envPair?null:await get(env,'turnstile_secret');
  let secret=env.TURNSTILE_SECRET_KEY||'';if(saved){try{secret=await unseal(env,saved);}catch{}}
  return Object.assign(Object.create(env),{ENV_PUBLIC_URL:origin||'',TURNSTILE_SITE_KEY:site||'',TURNSTILE_SECRET_KEY:secret});
}
export async function webhookSecret(env,create=false){
  if(env.ENV_BOT_SECRET)return env.ENV_BOT_SECRET;
  let secret=await get(env,'runtime_webhook_secret');
  if(!secret&&create){
    const candidate=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');
    await env.TG_BOT_DB.prepare("INSERT OR IGNORE INTO bot_settings(k,v) VALUES('runtime_webhook_secret',?)").bind(candidate).run();
    secret=await get(env,'runtime_webhook_secret');
  }
  return secret;
}
// Bootstrap must prove possession of the existing bot token (or configured control token).
// Never register a webhook based solely on an anonymous request or its Host header.
export function authorized(env,request){
  const header=request.headers.get('Authorization')||'';
  return header==='Bearer '+(env.ENV_CONTROL_TOKEN||env.ENV_BOT_TOKEN);
}
export async function setDefaultPanel(env,origin){
  await telegram(env,'setChatMenuButton',{menu_button:{type:'web_app',text:'个人面板',web_app:{url:new URL('/panel',origin).href}}});
}
export async function register(env,request){
  const u=new URL(env.ENV_PUBLIC_URL||request.url);
  if(u.protocol!=='https:'||u.username||u.password)throw Error('HTTPS origin required');
  const secret=await webhookSecret(env,true);
  await telegram(env,'setWebhook',{url:new URL('/endpoint',u.origin).href,secret_token:secret,allowed_updates:['message','edited_message','callback_query'],max_connections:1});
  await env.TG_BOT_DB.prepare("INSERT INTO bot_settings(k,v) VALUES('runtime_origin',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(u.origin).run();
}
