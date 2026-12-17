export class TelegramError extends Error{constructor(message,retryable=false,uncertain=false,retryAfter=0){super(message);this.retryable=retryable;this.uncertain=uncertain;this.retryAfter=retryAfter;}}
export async function telegram(env,method,body){
  let r,result;try{r=await fetch('https://api.telegram.org/bot'+env.ENV_BOT_TOKEN+'/'+method,{method:'POST',headers:body instanceof FormData?{}:{'Content-Type':'application/json'},body:body instanceof FormData?body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});result=await r.json();}catch{throw new TelegramError('Telegram transport uncertain',false,true);}
  if(r.ok&&result.ok)return result.result;
  if(r.status===429||result.error_code===429)throw new TelegramError('Telegram rate limit',true,false,Number(result.parameters?.retry_after)||30);
  if(r.status>=500)throw new TelegramError('Telegram server uncertain',false,true);
  throw new TelegramError('Telegram rejected '+method);
}
