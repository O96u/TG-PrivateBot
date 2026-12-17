const encoder = new TextEncoder();
async function hmac(key, message) {
  const k = await crypto.subtle.importKey('raw',key,{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC',k,encoder.encode(message)));
}
export async function verifyInitData(raw, token, now = Date.now()) {
  if (typeof raw !== 'string' || raw.length > 12000 || !token) return null;
  const p = new URLSearchParams(raw), seen = new Set();
  for (const [k] of p) { if (seen.has(k)) return null; seen.add(k); }
  const hash = p.get('hash'), auth = Number(p.get('auth_date'));
  if (!/^[a-f0-9]{64}$/.test(hash || '') || !Number.isSafeInteger(auth) || auth*1000 > now+30000 || now-auth*1000 > 300000) return null;
  p.delete('hash');
  const check = [...p].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+'='+v).join('\n');
  const secret = await hmac(encoder.encode('WebAppData'),token);
  const digest = await hmac(secret,check);
  let mismatch=0;
  for(let i=0;i<32;i++) mismatch |= digest[i]^parseInt(hash.slice(i*2,i*2+2),16);
  if(mismatch) return null;
  try { const u=JSON.parse(p.get('user')); return Number.isSafeInteger(u?.id)&&u.id>0&&!u.is_bot?String(u.id):null; } catch { return null; }
}
