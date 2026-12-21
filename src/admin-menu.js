import {telegram} from './telegram.js';
import {setBlock,isBlocked} from './database.js';
import {turnstileAvailable,turnstileRequested} from './runtime.js';
import {deliverOnce} from './delivery.js';
const db=env=>env.TG_BOT_DB;
const button=(text,callback_data)=>({text,callback_data});
const back=(to='menu')=>[button('‹ 返回',to)];
const put=(env,k,v)=>db(env).prepare('INSERT INTO bot_settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k,String(v)).run();
const get=async(env,k)=>(await db(env).prepare('SELECT v FROM bot_settings WHERE k=?').bind(k).first())?.v;
export async function settings(env){
 const rows=await db(env).prepare("SELECT k,v FROM bot_settings WHERE k IN ('verification','ad_protection','verify_days','ad_keywords')").all();
 const o=Object.fromEntries(rows.results.map(r=>[r.k,r.v]));
 const available=turnstileAvailable(env),requested=turnstileRequested(env);
 const mode=o.verification==='off'?'off':o.verification==='picture'?'picture':requested?'turnstile':'picture';
 return {mode,choice:o.verification||'auto',turnstile:mode==='turnstile',turnstileAvailable:available,ad:o.ad_protection!=='0',days:['7','30','90','365','0'].includes(o.verify_days)?Number(o.verify_days):30,keywords:(o.ad_keywords||'').split('\n').filter(Boolean)};
}
const modeName=c=>c.mode==='off'?'关闭':c.mode==='picture'?'图片验证':c.turnstileAvailable?'Turnstile':'Turnstile 配置不完整';
export function verificationUntil(c,now=Date.now()){return c.days===0?253402300799000:now+c.days*86400000;}
function profile(raw){try{return JSON.parse(raw||'{}')||{};}catch{return {};}}
export async function rememberUser(env,m,uid){
 const p={name:[m.from.first_name,m.from.last_name].filter(Boolean).join(' ').slice(0,120),username:String(m.from.username||'').slice(0,64),lastSeen:Date.now()};
 await put(env,'profile:'+uid,JSON.stringify(p));
}
async function screen(env,admin,text,rows,messageId){
 const body={chat_id:admin,text,reply_markup:{inline_keyboard:rows}};
 if(!messageId)return telegram(env,'sendMessage',body);
 try{return await telegram(env,'editMessageText',{...body,message_id:messageId});}catch(e){if(e.message==='Telegram rejected editMessageText')return;throw e;}
}
export async function menu(env,admin,messageId){
 const c=await settings(env),r=await db(env).prepare("SELECT COUNT(*) n FROM bot_hold WHERE status='held'").first();
 return screen(env,admin,'TG-PrivateBot\n\n人机验证：'+modeName(c)+'\n广告防护：'+(c.ad?'开启':'关闭')+'\n待审核消息：'+r.n+' 条\n\n引用访客消息即可回复。',[[button('👥 用户管理','users'),button('📥 拦截箱','holds:0')],[button('⚙️ 系统设置','settings'),button('📖 使用帮助','help')],[button('⭐ 新帖订阅','star:open')],[button('刷新','menu')]],messageId);
}
async function userHome(env,show){
 const r=await db(env).prepare('SELECT COUNT(*) n,COALESCE(SUM(blocked),0) blocked,COALESCE(SUM(trusted),0) trusted,COALESCE(SUM(verified_until>?),0) verified FROM bot_users').bind(Date.now()).first();
 return show('👥 用户管理\n\n累计用户：'+r.n+'\n已验证：'+r.verified+'\n黑名单：'+r.blocked+'\n信任名单：'+r.trusted,[[button('全部用户','ul:all:0'),button('搜索用户','search')],[button('黑名单','ul:blocked:0'),button('信任名单','ul:trusted:0')],back()]);
}
async function userList(env,show,filter,offset){
 const where={all:'1=1',blocked:'u.blocked=1',trusted:'u.trusted=1'}[filter];
 const r=await db(env).prepare("SELECT u.uid,u.blocked,u.trusted,p.v FROM bot_users u LEFT JOIN bot_settings p ON p.k='profile:'||u.uid WHERE "+where+" ORDER BY u.first_verified DESC,u.uid LIMIT 9 OFFSET ?").bind(offset).all();
 const rows=r.results.slice(0,8).map(u=>[button((u.blocked?'🚫 ':u.trusted?'⭐ ':'')+(profile(u.v).name||u.uid).slice(0,32)+' · '+u.uid,'user:'+u.uid)]);
 const nav=[];if(offset>0)nav.push(button('‹ 上一页','ul:'+filter+':'+Math.max(0,offset-8)));if(r.results.length>8)nav.push(button('下一页 ›','ul:'+filter+':'+(offset+8)));if(nav.length)rows.push(nav);
 rows.push(back('users'));return show(({all:'全部用户',blocked:'黑名单',trusted:'信任名单'})[filter]+'\n\n'+(r.results.length?'请选择用户。':'暂无用户。'),rows);
}
async function userDetail(env,show,uid){
 const u=await db(env).prepare("SELECT u.*,p.v,(SELECT COUNT(DISTINCT source_msg_id) FROM bot_map WHERE user_id=u.uid) messages FROM bot_users u LEFT JOIN bot_settings p ON p.k='profile:'||u.uid WHERE u.uid=?").bind(uid).first();
 if(!u)return show('未找到用户。',[back('users')]);
 const p=profile(u.v);
 return show('👤 用户详情\n\n昵称：'+(p.name||'未知')+'\nUID：'+uid+'\n用户名：'+(p.username?'@'+p.username:'未记录')+'\n验证：'+(u.verified_until>Date.now()?'已通过':'未通过 / 已过期')+'\n黑名单：'+(u.blocked?'已拉黑':'正常')+'\n信任：'+(u.trusted?'已信任':'普通用户')+'\n已转发消息：'+u.messages,[[button(u.blocked?'解除拉黑':'🚫 拉黑','ua:'+(u.blocked?'unblock':'block')+':'+uid),button(u.trusted?'取消信任':'⭐ 信任','ua:'+(u.trusted?'untrust':'trust')+':'+uid)],[button('重置验证','ua:reset:'+uid)],back('users')]);
}
export async function resetUser(env,uid,untrust=true){
 await db(env).batch([db(env).prepare('UPDATE bot_users SET verified_until=0,trusted=CASE WHEN ? THEN 0 ELSE trusted END WHERE uid=?').bind(untrust?1:0,uid),db(env).prepare('DELETE FROM bot_challenges WHERE uid=?').bind(uid),db(env).prepare('DELETE FROM bot_settings WHERE k=?').bind('picture:'+uid)]);
}
async function userAction(env,uid,action){
 if(action==='block'||action==='unblock')return setBlock(env,uid,action==='block');
 if(action==='trust'||action==='untrust')return db(env).prepare('UPDATE bot_users SET trusted=? WHERE uid=?').bind(action==='trust'?1:0,uid).run();
 return resetUser(env,uid);
}
export async function moderate(env,id,action){
 if(action==='discard'||action==='block'){
  const row=await db(env).prepare("UPDATE bot_hold SET status='discarded' WHERE id=? AND status='held' RETURNING uid").bind(id).first();
  if(!row)return '记录已处理。';if(action==='block')await setBlock(env,row.uid,true);return action==='block'?'已丢弃并拉黑。':'已丢弃。';
 }
 const row=await db(env).prepare("UPDATE bot_hold SET status='releasing' WHERE id=? AND status='held' RETURNING *").bind(id).first();
 if(!row)return '记录已处理。';
 if(await isBlocked(env,row.uid)){await db(env).prepare("UPDATE bot_hold SET status='held' WHERE id=?").bind(id).run();return '用户已拉黑，请先解除拉黑。';}
 try{await deliverOnce(env,'release:'+id,'forwardMessage',{chat_id:String(env.ENV_ADMIN_UID),from_chat_id:row.uid,message_id:row.message_id},row.uid,row.message_id);}
 catch{await db(env).prepare("UPDATE bot_hold SET status='review' WHERE id=?").bind(id).run();return '补发失败或状态不确定，请人工核对。';}
 await db(env).prepare("UPDATE bot_hold SET status='released' WHERE id=?").bind(id).run();return '已放行。';
}
async function holds(env,show,offset,notice=''){
 const total=(await db(env).prepare("SELECT COUNT(*) n FROM bot_hold WHERE status='held'").first()).n;
 offset=Math.max(0,Math.min(offset,total-1));
 const row=await db(env).prepare("SELECT * FROM bot_hold WHERE status='held' ORDER BY id DESC LIMIT 1 OFFSET ?").bind(offset).first();
 if(!row)return show('📥 拦截箱\n\n'+(notice?notice+'\n\n':'')+'暂无待审核消息。',[back()]);
 const p=profile(row.snapshot),reason={content_risk:'疑似广告或重复推广',edited_risk:'编辑后出现广告',cas:'历史拦截'}[row.reason]||'可疑内容';
 const rows=[[button('✅ 放行','ha:release:'+row.id+':'+offset),button('🗑 丢弃','ha:discard:'+row.id+':'+offset)],[button('🚫 拉黑并丢弃','ha:block:'+row.id+':'+offset),button('查看用户','user:'+row.uid)]];
 const nav=[];if(offset>0)nav.push(button('‹ 上一条','holds:'+(offset-1)));if(offset+1<total)nav.push(button('下一条 ›','holds:'+(offset+1)));if(nav.length)rows.push(nav);rows.push(back());
 return show('📥 拦截箱（'+(offset+1)+'/'+total+'）\n\n'+(notice?notice+'\n\n':'')+'UID：'+row.uid+'\n原因：'+reason+'\n内容：'+(p.text||'['+(p.type||'消息')+']').slice(0,1800),rows);
}
async function config(env,show){
 const c=await settings(env);return show('⚙️ 系统设置\n\n人机验证：'+modeName(c)+'\n广告防护：'+(c.ad?'开启':'关闭')+'\nTurnstile：'+(c.turnstileAvailable?'已配置':'未完整配置')+'\n验证有效期：'+(c.days?c.days+' 天':'长期有效')+'\n自定义关键词：'+c.keywords.length+' 个',[[button('人机验证设置','verify'),button('广告防护 · '+(c.ad?'开启':'关闭'),'ad')],[button('配置 Turnstile','turnstile'),button('验证有效期','days')],[button('自定义广告关键词','keywords')],back()]);
}
async function verification(env,show){const c=await settings(env);return show('🛡 人机验证\n\n自动模式：配置完整时使用 Turnstile；未配置时使用内置图片验证。配置不完整时不静默放行。',[[button((c.choice==='auto'?'✅ ':'')+'自动验证','verify:auto')],[button((c.choice==='picture'?'✅ ':'')+'图片验证','verify:picture')],[button((c.choice==='off'?'✅ ':'')+'关闭验证','verify:off')],back('settings')]);}
async function prompt(env,show,kind,messageId){await put(env,'admin_input',JSON.stringify({kind,messageId,expires:Date.now()+300000}));return show(kind==='search'?'请输入 UID、用户名或昵称（直接发送文字）。\n5 分钟内有效；/cancel 取消。':'请输入广告关键词，每行一个，最多 30 个。\n发送 /clear 清空，/cancel 取消。',[back(kind==='search'?'users':'settings')]);}
export async function consumeAdminInput(env,m,admin){
 if(m.reply_to_message)return false;
 const raw=await get(env,'admin_input');if(!raw)return false;const state=profile(raw);
 if(state.expires<Date.now()){await db(env).prepare("DELETE FROM bot_settings WHERE k='admin_input'").run();return false;}
 const input=(m.text||'').trim();if(!input)return false;
 if(input.startsWith('/')&&!['/cancel','/clear'].includes(input)){await db(env).prepare("DELETE FROM bot_settings WHERE k='admin_input'").run();return false;}
 await db(env).prepare("DELETE FROM bot_settings WHERE k='admin_input'").run();
 const show=(text,rows)=>screen(env,admin,text,rows,state.messageId);
 if(input==='/cancel'){await menu(env,admin,state.messageId);return true;}
 if(state.kind==='keywords'){
 const words=input==='/clear'?[]:[...new Set(input.split('\n').map(x=>x.trim()).filter(Boolean))].slice(0,30).map(x=>x.slice(0,100));
 await put(env,'ad_keywords',words.join('\n'));await config(env,show);return true;
 }
 const needle=input.replace(/^@/,'').slice(0,120).toLowerCase();
 const r=await db(env).prepare("SELECT u.uid,p.v FROM bot_users u LEFT JOIN bot_settings p ON p.k='profile:'||u.uid WHERE instr(u.uid,?)>0 OR instr(lower(CASE WHEN json_valid(p.v) THEN json_extract(p.v,'$.username') ELSE '' END),?)>0 OR instr(lower(CASE WHEN json_valid(p.v) THEN json_extract(p.v,'$.name') ELSE '' END),?)>0 LIMIT 15").bind(needle,needle,needle).all();
 await show('搜索结果\n\n'+(r.results.length?'请选择用户。':'未找到匹配用户。'),[...r.results.map(u=>[button((profile(u.v).name||u.uid).slice(0,30)+' · '+u.uid,'user:'+u.uid)]),[button('重新搜索','search')],back('users')]);return true;
}
export async function callback(env,q){
 const admin=String(env.ENV_ADMIN_UID),d=q.data||'',mid=q.message?.message_id;
 if(String(q.from?.id)!==admin||String(q.message?.chat?.id)!==admin||q.message?.chat?.type!=='private')return;
 await telegram(env,'answerCallbackQuery',{callback_query_id:q.id}).catch(()=>{});
 await db(env).prepare("DELETE FROM bot_settings WHERE k='admin_input'").run();
 const show=(text,rows)=>screen(env,admin,text,rows,mid);
 if(d==='menu')return menu(env,admin,mid);
 if(d==='users')return userHome(env,show);
 if(d==='settings')return config(env,show);
 if(d==='verify')return verification(env,show);
 if(d==='search'||d==='keywords')return prompt(env,show,d,mid);
 if(d==='help')return show('📖 使用帮助\n\n引用访客消息即可回复。\n/block 拉黑 · /unblock 解封\n/trust 信任 · /untrust 取消信任\n/reset 重置验证 · /info 用户信息\n/spam 拦截箱 · /delivery 异常投递\n/start 管理中心',[back()]);
 if(d==='turnstile'){
 const rows=[];try{const url=new URL('/start',env.ENV_PUBLIC_URL);if(url.protocol==='https:')rows.push([{text:'打开安全配置网页',url:url.href}]);}catch{}
 rows.push(back('settings'));return show('Turnstile 配置\n\n通过安全网页输入 Site Key 和 Secret Key；环境变量优先。密钥不会在 Telegram 回显。',rows);
 }
 if(d==='days'){const c=await settings(env);return show('验证有效期\n\n仅影响之后通过的验证。',[[7,30,90].map(n=>button((c.days===n?'✅ ':'')+n+' 天','days:'+n)),[button((c.days===365?'✅ ':'')+'365 天','days:365'),button((c.days===0?'✅ ':'')+'长期有效','days:0')],back('settings')]);}
 if(d==='ad'){const c=await settings(env);await put(env,'ad_protection',c.ad?'0':'1');return config(env,show);}
 let m;
 if((m=/^days:(7|30|90|365|0)$/.exec(d))){await put(env,'verify_days',m[1]);return config(env,show);}
 if((m=/^verify:(auto|picture|off)$/.exec(d))){await put(env,'verification',m[1]);return verification(env,show);}
 if((m=/^ul:(all|blocked|trusted):(\d{1,6})$/.exec(d)))return userList(env,show,m[1],Number(m[2]));
 if((m=/^user:(\d{1,20})$/.exec(d)))return userDetail(env,show,m[1]);
 if((m=/^ua:(block|unblock|trust|untrust|reset):(\d{1,20})$/.exec(d))){await userAction(env,m[2],m[1]);return userDetail(env,show,m[2]);}
 if((m=/^(block|unblock|trust):(\d{1,20})$/.exec(d))){await userAction(env,m[2],m[1]);return userDetail(env,show,m[2]);}
 if(d==='holds')return holds(env,show,0);
 if((m=/^holds:(\d{1,6})$/.exec(d)))return holds(env,show,Number(m[1]));
 if((m=/^ha:(release|discard|block):(\d{1,15}):(\d{1,6})$/.exec(d)))return holds(env,show,Number(m[3]),await moderate(env,Number(m[2]),m[1]));
 return menu(env,admin,mid);
}
