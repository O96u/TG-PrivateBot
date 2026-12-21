import {webSubscriptions} from '../nodeseek.js';
import {ready,authorized,register,webhookSecret,runtimeEnv,turnstileAvailable,setDefaultPanel} from '../runtime.js';
import {telegram} from '../telegram.js';
import {initializeDatabase,databaseReady} from '../schema.js';
import {seal} from '../security/secrets.js';
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'"};
const json=(data,status=200)=>Response.json(data,{status,headers});
const html=String.raw`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TG-PrivateBot 初始化</title><style>*{box-sizing:border-box}body{font:16px system-ui;background:#f5f7fa;color:#202937;margin:0;padding:24px}main{max-width:620px;margin:32px auto;background:white;border:1px solid #e1e5eb;border-radius:16px;padding:28px}h1{font-size:25px;margin:0 0 8px}p{line-height:1.65;color:#526074}label{display:block;margin:20px 0 8px}input,button{width:100%;font:inherit;padding:12px;border-radius:8px;border:1px solid #cbd5e1}button{margin-top:12px;background:#2563eb;color:white;border:0;cursor:pointer}button.secondary{background:#e9eef5;color:#24354b}button:disabled{opacity:.5}pre{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.7;background:#f5f7fa;padding:14px;border-radius:8px;font:14px system-ui}small{color:#64748b}hr{border:0;border-top:1px solid #e1e5eb;margin:28px 0}
#sources{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:10px}
#sources label{margin:0;padding:12px;border:1px solid #dbe3ec;border-radius:10px;cursor:pointer}
#sources label:has(:checked){background:#eff6ff;border-color:#93b9fa}
#sources input{width:17px;height:17px;vertical-align:middle;margin:0 9px 2px 0;accent-color:#2563eb}
#sources small{display:block;margin:5px 0 0 26px;overflow-wrap:anywhere}
#editor{border:0;margin:16px 0 0;padding:0;min-width:0}
#editor textarea{width:100%;font:inherit;border:1px solid #cbd5e1;border-radius:8px;padding:12px;resize:vertical}
#watchInfo{display:block;margin-top:10px;line-height:1.6}
@media(max-width:520px){body{padding:10px}main{padding:18px;margin:10px auto}}
</style></head><body><main><h1>TG-PrivateBot</h1><p>机器人初始化与运行状态。首次部署只需配置 Bot Token、管理员 UID 和 D1 绑定。</p><label for="credential">管理凭据</label><input id="credential" type="password" autocomplete="off" spellcheck="false" placeholder="Bot Token 或独立管理密钥"><button id="check" class="secondary">检查运行状态</button><button id="init">初始化 / 注册 Webhook</button><hr><section id="subscriptions">
<h2>多站新帖订阅</h2>
<p>输入上方管理凭据，读取已保存的站点和关键词。每分钟检查一次，标题命中任一关键词就推送到 Telegram。</p>
<button id="watchLoad" class="secondary">读取订阅与站点状态</button>
<fieldset id="editor" hidden>
<div id="sources"></div>
<label for="keywords">共享关键词</label>
<textarea id="keywords" rows="3" placeholder="surge，VPS，拼车"></textarea>
<small>用逗号或换行分隔，不区分大小写。取消全部勾选可暂停推送。</small>
<button id="watchSave">保存订阅</button>
</fieldset>
<output id="watchInfo" role="status"></output></section>
<hr><h2>Turnstile 配置</h2><p>请在 Cloudflare 小组件的 Hostname Management 中添加当前 Worker 域名。保存成功不代表验证服务已通过测试。</p><p>可选；环境变量优先，Secret Key 不回显。</p><label for="site">Site Key</label><input id="site" autocomplete="off"><label for="secret">Secret Key</label><input id="secret" type="password" autocomplete="off"><button id="save" class="secondary">保存 Turnstile</button><button id="clear" class="secondary">清除网页配置</button><pre id="result" role="status" aria-live="polite">请先输入管理凭据。</pre><small>凭据仅通过 HTTPS 请求头发送，不保存到浏览器。若已有其他 Webhook，初始化前会要求确认切换。</small></main><script>const credential=document.getElementById("credential"),result=document.getElementById("result"),buttons=[document.getElementById("check"),document.getElementById("init"),document.getElementById("save"),document.getElementById("clear")];async function run(action,replace=false){if(!credential.value.trim()){result.textContent="请输入管理凭据";return}buttons.forEach(b=>b.disabled=true);result.textContent="正在检查…";try{const r=await fetch("/start",{method:"POST",headers:{"Authorization":"Bearer "+credential.value.trim(),"Content-Type":"application/json"},body:JSON.stringify({action,replace,...(action==="turnstile-save"?{site:document.getElementById("site").value.trim(),secret:document.getElementById("secret").value.trim()}: {})})});const data=await r.json();result.textContent=data.message+(data.steps?"\n\n"+data.steps.join("\n"):"");if(data.confirm&&confirm("此 Bot 已绑定其他 Webhook，确认切换到当前 Worker？")){await run("initialize",true);return}if(r.ok&&action==="initialize")credential.value=""}catch{result.textContent="请求失败，请检查 Worker 地址及日志。"}finally{buttons.forEach(b=>b.disabled=false)}}buttons[0].onclick=()=>run("status");buttons[1].onclick=()=>run("initialize");document.getElementById("save").onclick=async()=>{await run("turnstile-save");document.getElementById("secret").value=""};document.getElementById("clear").onclick=()=>{if(confirm("清除数据库中的 Turnstile 配置？环境变量不受影响。"))run("turnstile-clear")};
const el=id=>document.getElementById(id);
let dirty=false;
el('editor').oninput=()=>{dirty=true;el('watchInfo').textContent='尚未保存'};
async function subscriptions(save){
  const info=el('watchInfo'),editor=el('editor'),load=el('watchLoad');
  if(!credential.value.trim()){info.textContent='请先输入上方管理凭据';credential.focus();return}
  if(!save&&dirty&&!confirm('重新读取将放弃未保存的修改，继续吗？'))return;
  const active=Array.from(el('sources').querySelectorAll('input:checked'),node=>node.value);
  editor.disabled=load.disabled=true;
  info.textContent=save?'正在保存…':'正在读取…';
  try{
    const response=await fetch('/start',{method:'POST',headers:{Authorization:'Bearer '+credential.value.trim(),'Content-Type':'application/json'},
      body:JSON.stringify(save?{action:'subscriptions-save',active,keywords:el('keywords').value}:{action:'subscriptions'})});
    const data=await response.json();
    if(!response.ok){info.textContent=data.message;return}
    el('sources').replaceChildren(...data.sites.map(site=>{
      const label=document.createElement('label'),box=document.createElement('input'),status=document.createElement('small');
      box.type='checkbox';box.checked=site.enabled;box.value=site.id;status.textContent=site.status;
      label.append(box,site.name,status);return label;
    }));
    el('keywords').value=data.words.join('，');
    editor.hidden=false;dirty=false;
    info.textContent=(save?'已保存':'已读取')+' · '+data.sites.filter(s=>s.enabled).length+' 个站点 · '+data.words.length+' 个关键词';
    load.textContent='重新读取与刷新状态';
  }catch{info.textContent='请求失败，请检查网络或 Worker 日志。'}
  finally{editor.disabled=load.disabled=false}
}
el('watchLoad').onclick=()=>subscriptions(false);
el('watchSave').onclick=()=>subscriptions(true);
</script></body></html>`;
export async function startPage(request,env){
  if(request.method==='GET')return new Response(html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
  if(request.method!=='POST')return json({message:'仅支持 GET 和 POST'},405);
  if(!env.ENV_BOT_TOKEN||!authorized(env,request))return json({message:'管理凭据不正确，或 Bot Token 尚未配置。'},403);
  if(!ready(env))return json({message:'请检查管理员 UID 与 TG_BOT_DB 绑定。'},503);
  let body;try{body=await request.json();}catch{return json({message:'请求格式错误'},400);}
  if(['subscriptions','subscriptions-save'].includes(body?.action)){
    try{
      const data=await webSubscriptions(env,body);
      return data.error?json({message:data.error},400):json(data);
    }catch{return json({message:'订阅操作失败，请检查 D1 是否已初始化。'},500);}
  }
  if(!['status','initialize','turnstile-save','turnstile-clear'].includes(body?.action))return json({message:'操作无效'},400);
  const steps=['✓ Bot Token 已配置','✓ 管理员 UID 已配置'];
  try{
    if(body.action.startsWith('turnstile-')){
      await initializeDatabase(env);
      if(body.action==='turnstile-save'){
        if(typeof body.site!=='string'||typeof body.secret!=='string'||!/^[a-zA-Z0-9_-]+$/.test(body.site.trim())||!body.secret.trim()||body.site.length>256||body.secret.length>512)return json({message:'请填写完整的 Site Key 和 Secret Key。'},400);
        const encrypted=await seal(env,body.secret.trim());
        await env.TG_BOT_DB.batch([env.TG_BOT_DB.prepare("INSERT INTO bot_settings(k,v) VALUES('turnstile_site',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(body.site.trim()),env.TG_BOT_DB.prepare("INSERT INTO bot_settings(k,v) VALUES('turnstile_secret',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(encrypted)]);
      }else await env.TG_BOT_DB.prepare("DELETE FROM bot_settings WHERE k IN ('turnstile_site','turnstile_secret')").run();
      return json({message:body.action==='turnstile-save'?'配置已保存，实际验证请在 Telegram 测试。':'网页配置已清除。',steps:[(env.TURNSTILE_SITE_KEY||env.TURNSTILE_SECRET_KEY)?'环境变量优先，可能覆盖网页配置。':'自动模式会根据配置选择验证方式。']});
    }
    const u=new URL(env.ENV_PUBLIC_URL||request.url);
    if(u.protocol!=='https:')return json({message:'请使用 HTTPS Worker 地址。'},400);
    const target=new URL('/endpoint',u.origin).href;
    const initialized=await databaseReady(env);
    steps.push(initialized?'✓ D1 数据表已初始化':'○ D1 尚未初始化');
    if(initialized){const effective=await runtimeEnv(env);steps.push(turnstileAvailable(effective)?'✓ Turnstile 密钥完整（尚需实际验证）':'○ Turnstile 未完整配置');steps.push('配置来源：'+((env.TURNSTILE_SITE_KEY||env.TURNSTILE_SECRET_KEY)?'环境变量（整组优先）':'D1 网页设置'));steps.push('实际 Site Key：'+(effective.TURNSTILE_SITE_KEY||'未配置'));steps.push('验证域名：'+(effective.ENV_PUBLIC_URL?new URL(effective.ENV_PUBLIC_URL).hostname:u.hostname));steps.push('请在该 Site Key 对应的 Turnstile 小组件主机名管理中授权上述域名（110200）。');}
    const bot=await telegram(env,'getMe',{});
    steps.push('✓ Telegram Bot API 正常：@'+(bot.username||'unknown'));
    const info=await telegram(env,'getWebhookInfo',{});
    const same=info.url===target;
    steps.push(same?'✓ Webhook 地址正确':info.url?'○ 已绑定其他 Webhook':'○ 尚未注册 Webhook');
    const secret=initialized?await webhookSecret(env):null;
    const healthy=initialized&&same&&!!secret&&!info.last_error_message;
    if(body.action==='status')return json({message:healthy?'配置检查通过，请在 Telegram 发送 /start 实测。':'尚未完全就绪，请执行初始化或检查日志。',steps});
    if(info.url&&!same&&body.replace!==true)return json({message:'检测到其他 Webhook，需要确认切换。',steps,confirm:true},409);
    if(!initialized){await initializeDatabase(env);steps.push('✓ D1 初始化完成');}
    // Do not replace a known-good registration on repeated visits.
    if(!same||!secret||info.last_error_message){
      await register(env,request);steps.push('✓ Webhook 注册成功');
    }else{steps.push('✓ 已存在注册，无需重复注册');}
    // Recover runtime origin if registration already existed.
    await env.TG_BOT_DB.prepare("INSERT INTO bot_settings(k,v) VALUES('runtime_origin',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(u.origin).run();
    try{await setDefaultPanel(env,u.origin);steps.push('✓ 默认个人面板已设置');}catch{steps.push('○ 默认菜单设置失败，可在聊天发送 /start 重试');}
    return json({message:'初始化完成。请返回 Telegram 发送 /start 测试。',steps});
  }catch(e){console.error('Initialization failed',e?.name||'Error');return json({message:'初始化失败，请检查 D1 绑定、Bot Token 和 Worker 日志。',steps},500);}
}
