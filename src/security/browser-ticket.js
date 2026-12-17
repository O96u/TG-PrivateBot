const enc=new TextEncoder();
const key=env=>crypto.subtle.importKey('raw',enc.encode('TG-PrivateBot/browser-ticket/v1:'+env.ENV_BOT_TOKEN),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
export async function issueBrowserTicket(env,uid,nonce,expires,now=Date.now()){
 const end=Math.min(Number(expires),now+300000);
 if(!/^[1-9]\d{0,19}$/.test(uid)||!/^[a-f0-9]{32}$/.test(nonce)||!Number.isSafeInteger(end)||end<=now)throw Error('Invalid browser challenge');
 const data=uid+'.'+nonce+'.'+end;
 return data+'.'+hex(await crypto.subtle.sign('HMAC',await key(env),enc.encode(data)));
}
export async function readBrowserTicket(env,raw,nonce,now=Date.now()){
 if(typeof raw!=='string'||raw.length>160)return null;
 const m=/^([1-9]\d{0,19})\.([a-f0-9]{32})\.(\d{13})\.([a-f0-9]{64})$/.exec(raw);
 if(!m||m[2]!==nonce||Number(m[3])<=now||Number(m[3])>now+300000)return null;
 const sig=Uint8Array.from(m[4].match(/../g),x=>parseInt(x,16));
 return await crypto.subtle.verify('HMAC',await key(env),sig,enc.encode(m.slice(1,4).join('.')))?m[1]:null;
}
export async function browserLink(env,uid,challenge){
 const url=new URL('/verify',env.ENV_PUBLIC_URL);url.searchParams.set('nonce',challenge.nonce);url.hash=new URLSearchParams({ticket:await issueBrowserTicket(env,uid,challenge.nonce,challenge.expires)}).toString();return url.href;
}
