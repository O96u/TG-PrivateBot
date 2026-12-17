export function hasExternalLink(m) {
  const text=(m.text||m.caption||'').normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g,'');
  return [...(m.entities||[]),...(m.caption_entities||[])].some(e=>['url','text_link','mention'].includes(e.type)) || /(?:https?:\/\/|www\.|t\.me\/|telegram\.me\/|[\p{L}\d-]+\.(?:com|net|org|xyz|top|io|cn|me)\b)/iu.test(text);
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
