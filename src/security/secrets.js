const encoder=new TextEncoder();
async function key(env){const bytes=await crypto.subtle.digest('SHA-256',encoder.encode('TG-PrivateBot/turnstile/v1:'+env.ENV_BOT_TOKEN));return crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);}
const b64=a=>btoa(String.fromCharCode(...new Uint8Array(a)));
const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export async function seal(env,value){const iv=crypto.getRandomValues(new Uint8Array(12));const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(env),encoder.encode(value));return b64(iv)+'.'+b64(data);}
export async function unseal(env,value){const [iv,data]=value.split('.');return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(iv)},await key(env),un64(data)));}
