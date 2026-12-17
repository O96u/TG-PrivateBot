export async function verifyTurnstile(env,token,nonce) {
  if(!env.TURNSTILE_SECRET_KEY || typeof token!=='string' || token.length>2048 || !token) return false;
  const r=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:token}),signal:AbortSignal.timeout(8000)});
  if(!r.ok){console.warn('Turnstile Siteverify HTTP',r.status);return false;}
  const result=await r.json();
  if(result.success!==true){console.warn('Turnstile Siteverify rejected',(result['error-codes']||[]).filter(x=>typeof x==='string').map(x=>x.slice(0,80)));return false;}
  if(result.hostname!==new URL(env.ENV_PUBLIC_URL).hostname)console.warn('Turnstile hostname mismatch');
  return result.success===true && result.hostname===new URL(env.ENV_PUBLIC_URL).hostname && result.action==='privatebot_verify' && result.cdata===nonce;
}
