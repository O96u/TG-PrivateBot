import {miniappPage} from './miniapp.js';
export function verifyPage(env,nonce){
 if(!/^[a-zA-Z0-9_-]+$/.test(env.TURNSTILE_SITE_KEY||'')||!/^[a-f0-9]{32}$/.test(nonce))return new Response('Invalid configuration or challenge',{status:400});
 return miniappPage('verify',env.TURNSTILE_SITE_KEY,nonce);
}
