import {miniappPage} from './miniapp.js';
export function turnstileDiagnostics(env,request){
 const site=new URL(request.url).searchParams.get('key')==='configured'?env.TURNSTILE_SITE_KEY:'1x00000000000000000000AA';
 if(!/^[a-zA-Z0-9_-]+$/.test(site||''))return new Response('Site Key 尚未配置或格式错误',{status:503});
 return miniappPage('diagnostic',site);
}
