export async function verifyTurnstile(env,token,nonce) {
  if(!env.TURNSTILE_SECRET_KEY || typeof token!=='string' || token.length>2048 || !token) return false;
  const r=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:token}),signal:AbortSignal.timeout(8000)});
  if(!r.ok) return false;
  const result=await r.json();
  return result.success===true && result.hostname===new URL(env.ENV_PUBLIC_URL).hostname && result.action==='privatebot_verify' && result.cdata===nonce;
}
