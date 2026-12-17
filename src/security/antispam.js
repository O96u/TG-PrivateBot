export function hasExternalLink(m) {
  const text=(m.text||m.caption||'').normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g,'');
  return [...(m.entities||[]),...(m.caption_entities||[])].some(e=>['url','text_link','mention'].includes(e.type)) || /(?:https?:\/\/|www\.|t\.me\/|telegram\.me\/|[\p{L}\d-]+\.(?:com|net|org|xyz|top|io|cn|me)\b)/iu.test(text);
}
export async function casListed(env,uid) {
  if(env.ENABLE_CAS!=='true') return false;
  try {
    const cached=await env.TG_BOT_DB.prepare('SELECT listed FROM bot_cas WHERE uid=? AND expires>?').bind(uid,Date.now()).first();
    if(cached) return !!cached.listed;
    const r=await fetch('https://api.cas.chat/check?user_id='+encodeURIComponent(uid),{signal:AbortSignal.timeout(2500)});
    if(!r.ok) return false;
    const data=await r.json();
    if(typeof data.ok!=='boolean') return false;
    await env.TG_BOT_DB.prepare('INSERT INTO bot_cas(uid,listed,expires) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET listed=excluded.listed,expires=excluded.expires').bind(uid,data.ok?1:0,Date.now()+3600000).run();
    return data.ok;
  } catch {return false;}
}

export function normalizeText(raw='') {
  return String(raw).normalize('NFKC').toLowerCase().replace(/[\p{Cf}\p{M}]/gu,'').replace(/[\p{P}\p{S}\s]+/gu,'');
}
export function evidence(m) {
  const norm=normalizeText(m.text||m.caption||'');
  return {norm,link:hasExternalLink(m),promotion:/(兼职刷单|稳赚不赔|日入千元|高额返利|投资带单|代办贷款|空投领取)/u.test(norm)};
}
export async function duplicateAd(env,uid,m) {
  const e=evidence(m);
  if(e.norm.length<12||(!e.link&&!e.promotion))return false;
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(e.norm)))).map(b=>b.toString(16).padStart(2,'0')).join('');
  await env.TG_BOT_DB.prepare('INSERT INTO bot_fingerprints(hash,uid,seen) VALUES(?,?,?) ON CONFLICT(hash,uid) DO UPDATE SET seen=excluded.seen').bind(hash,uid,Date.now()).run();
  const row=await env.TG_BOT_DB.prepare('SELECT COUNT(*) n FROM bot_fingerprints WHERE hash=? AND seen>?').bind(hash,Date.now()-86400000).first();
  return row.n>=3;
}
