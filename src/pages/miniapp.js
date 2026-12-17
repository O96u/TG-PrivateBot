import {js,css,version} from '../generated/miniapp.js';
const policy="default-src 'none'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; connect-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://challenges.cloudflare.com; base-uri 'none'; form-action 'none'";
export function miniappPage(mode,siteKey='',challenge=''){
 if(!['verify','panel','diagnostic'].includes(mode)||!/^[a-zA-Z0-9_-]*$/.test(siteKey)||!/^[a-f0-9]*$/.test(challenge))return new Response('Invalid configuration',{status:400});
 const title=mode==='panel'?'个人面板':mode==='diagnostic'?'Turnstile 加载诊断':'安全验证';
 const html='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="color-scheme" content="light dark"><title>'+title+'</title><link rel="stylesheet" href="/miniapp/'+version+'/app.css"></head><body><div id="app" data-mode="'+mode+'" data-site-key="'+siteKey+'" data-challenge="'+challenge+'"><main><h1>'+title+'</h1><p>正在加载…</p><noscript>请启用 JavaScript。</noscript></main></div><script src="/miniapp/'+version+'/app.js" defer></script></body></html>';
 return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'strict-origin','X-Content-Type-Options':'nosniff','Content-Security-Policy':policy}});
}
export function miniappAsset(request){
 const path=new URL(request.url).pathname;
 if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
 const isJs=path==='/miniapp/'+version+'/app.js',isCss=path==='/miniapp/'+version+'/app.css';
 if(!isJs&&!isCss)return new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}});
 return new Response(request.method==='HEAD'?null:isJs?js:css,{headers:{'Content-Type':isJs?'text/javascript; charset=utf-8':'text/css; charset=utf-8','Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff'}});
}
