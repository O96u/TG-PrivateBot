import {telegram,TelegramError} from './telegram.js';
import {deliverOnce} from './delivery.js';

const key='nodeseek:watch';
async function read(db){
  const row=await db.prepare('SELECT v FROM bot_settings WHERE k=?').bind(key).first();
  return JSON.parse(row?.v||'null');
}

function decode(s){
  if(s.startsWith('<![CDATA[')&&s.endsWith(']]>'))return s.slice(9,-3);
  return s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi,(raw,name)=>{
    if(name[0]!=='#')return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[name]||raw;
    const n=Number(name.slice(1).replace(/^x/i,'0x'));
    return n<=0x10ffff?String.fromCodePoint(n):raw;
  });
}

export function parseFeed(xml){
  const posts=[];
  for(const [item] of xml.matchAll(/<item\b[^>]*>[\s\S]*?<\/item>/gi)){
    const title=decode(item.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1].trim()||'');
    const link=decode(item.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1].trim()||'');
    const id=Number(link.match(/^https?:\/\/(?:www\.)?nodeseek\.com\/post-(\d+)(?:-|\/|$)/i)?.[1]);
    if(title&&Number.isSafeInteger(id)&&id>0)posts.push({id,title});
  }
  if(!posts.length)throw new Error('Invalid NodeSeek feed');
  return posts.sort((a,b)=>a.id-b.id);
}

export function parsePage(html){
  const posts=new Map();
  for(const [,num,body] of html.matchAll(/<a\b[^>]*\shref=["'](?:https:\/\/www\.nodeseek\.com)?\/post-(\d+)-1["'][^>]*>([\s\S]*?)<\/a>/gi)){
    const title=decode(body.replace(/<[^>]*>/g,'').trim());
    const id=Number(num);
    if(title&&Number.isSafeInteger(id)&&!posts.has(id))posts.set(id,{id,title});
  }
  if(!posts.size)throw new Error('Invalid page');
  return [...posts.values()].sort((a,b)=>a.id-b.id);
}

async function feed(){
  const errors=[];
  for(const [source,url,parse] of [
    ['RSS','https://rss.nodeseek.com/',parseFeed],
    ['首页','https://www.nodeseek.com/',parsePage]
  ]){
    try{
      const res=await fetch(url,{signal:AbortSignal.timeout(5000),headers:{Accept:'application/rss+xml, application/xml, text/html, */*'}});
      if(!res.ok){errors.push(source+' HTTP '+res.status);continue;}
      const body=await res.text();
      try{return {posts:parse(body),source};}
      catch{errors.push(source+' 无有效帖子');}
    }catch(e){errors.push(source+(e.name==='TimeoutError'?' 超时':' 连接失败'));}
  }
  return {error:errors.join('，')};
}


const sites={
  ns:['NodeSeek','www.nodeseek.com','/post-','-1'],
  sb:['SB.SB','sb.sb','/t/','/','/new/'],
  v2:['V2EX','www.v2ex.com','/t/','','/api/topics/latest.json','/?tab=all'],
  let:['LowEndTalk','lowendtalk.com','/discussion/','','/discussions'],
  nl:['NodeLoc','www.nodeloc.com','/t/topic/','','/latest.json?order=created','/latest'],
  ld:['LINUX DO','linux.do','/t/topic/','','/latest.json?order=created','/latest']
};
const ids=Object.keys(sites);
export function parseTopics(site,body){
  const [,host,prefix]=sites[site];
  const found=new Map();
  function add(id,title){
    if(Number.isSafeInteger(id)&&id>0&&typeof title==='string'&&title.trim()&&!found.has(id))
      found.set(id,{id,title:title.trim()});
  }
  if(/^\s*[\[{]/.test(body)){
    const data=JSON.parse(body);
    for(const t of Array.isArray(data)?data:data.topic_list.topics)add(t.id,t.title);
  }else{
    for(const [,href,label] of body.matchAll(/<a\b[^>]*\shref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)){
      let url;
      try{url=new URL(href,'https://'+host);}catch{continue;}
      if(url.hostname.replace(/^www\./,'')!==host.replace(/^www\./,''))continue;
      const path=url.pathname;
      const id=['nl','ld'].includes(site)?path.match(/^\/t\/(?:[^/]+\/)?(\d+)\/?$/)?.[1]:
        path.startsWith(prefix)?path.slice(prefix.length).match(/^(\d+)(?:\/[^/]*)?\/?$/)?.[1]:null;
      const title=decode(label.replace(/<[^>]*>/g,'').trim());
      if(!/^\d+$/.test(title))add(Number(id),title);
    }
  }
  if(!found.size)throw new Error('No topics');
  return [...found.values()].sort((a,b)=>a.id-b.id);
}

async function loadSite(site){
  if(site==='ns')return feed();
  const [,host,,, ...paths]=sites[site];
  const errors=[];
  for(const path of paths){
    try{
      const res=await fetch('https://'+host+path,{signal:AbortSignal.timeout(6000)});
      if(!res.ok){errors.push('HTTP '+res.status);continue;}
      const body=await res.text();
      try{return {posts:parseTopics(site,body),source:path.includes('json')?'API':'网页'};}
      catch{errors.push('无有效帖子');}
    }catch(e){errors.push(e.name==='TimeoutError'?'超时':'连接失败');}
  }
  return {error:errors.join(' / ')};
}

function config(raw){
  if(!raw)return {words:[],active:[],states:{}};
  if(raw.states)return raw;
  return {words:raw.words,active:['ns'],states:{ns:{last:raw.last,status:raw.status}}};
}
const split=s=>[...new Set(s.toLowerCase().split(/[,，、\n]/).map(w=>w.trim()).filter(Boolean))];
const button=(text,action)=>({text,callback_data:'star:'+action});
export async function star(env,input='',q=null){
  const db=env.TG_BOT_DB;
  const cfg=config(await read(db));
  const chat_id=env.ENV_ADMIN_UID;
  const reply=text=>telegram(env,'sendMessage',{chat_id,text});
  const action=q?.data.slice(5);
  if(q)await telegram(env,'answerCallbackQuery',{callback_query_id:q.id});
  if(action==='add'||action==='del'){
    return telegram(env,'sendMessage',{chat_id,text:action==='add'?'⭐ 添加关键词（逗号分隔）':'⭐ 删除关键词（逗号分隔）',reply_markup:{force_reply:true,selective:false}});
  }
  let changed=false;
  if(ids.includes(action)||action==='all'||action==='none'){
    cfg.active=action==='all'?[...ids]:action==='none'?[]:cfg.active.includes(action)?
      cfg.active.filter(s=>s!==action):[...cfg.active,action];
    for(const id of ids)if(!cfg.active.includes(id))delete cfg.states[id];
    changed=true;
  }
  if(input.trim()){
    const remove=/^del\s/i.test(input);
    const list=split(input.replace(/^(add|del)\s+/i,''));
    if(!list.length)return reply('请输入关键词。');
    const words=remove?cfg.words.filter(w=>!list.includes(w)):[...new Set([...cfg.words,...list])];
    if(words.length>30||words.some(w=>w.length>80))return reply('最多 30 个关键词，每个最多 80 字符。');
    cfg.words=words;
    if(!words.length)cfg.states={};
    changed=true;
  }
  if(changed)await db.prepare('INSERT OR REPLACE INTO bot_settings(k,v) VALUES(?,?)').bind(key,JSON.stringify(cfg)).run();
  const rows=ids.map(id=>button((cfg.active.includes(id)?'✅ ':'▫️ ')+sites[id][0],id));
  const lines=cfg.active.map(id=>sites[id][0]+' · '+(cfg.states[id]?.status||'等待首次检查'));
  const text=['⭐ 新帖订阅   '+cfg.active.length+'/6','', '🔎 '+(cfg.words.join('  ·  ')||'请添加关键词'),'',
    !cfg.active.length?'请选择站点':!cfg.words.length?'添加关键词后开始检查':lines.join('\n'),'','每分钟检查标题，命中任一关键词即推送。','直接添加：/star surge, 拼车'].join('\n');
  const inline_keyboard=[rows.slice(0,2),rows.slice(2,4),rows.slice(4),[button('全选','all'),button('暂停全部','none')],[button('＋ 添加关键词','add'),button('－ 删除关键词','del')],[button('刷新状态','show')]];
  const message_id=q?.message.message_id;
  if(message_id&&q.message.text===text&&JSON.stringify(q.message.reply_markup?.inline_keyboard)===JSON.stringify(inline_keyboard))return;
  return telegram(env,message_id&&action!=='open'?'editMessageText':'sendMessage',{chat_id,...(message_id&&action!=='open'?{message_id}:{}),text,reply_markup:{inline_keyboard}});
}

export async function watchCommand(env,text){
  const db=env.TG_BOT_DB;
  const reply=text=>telegram(env,'sendMessage',{chat_id:env.ENV_ADMIN_UID,text});
  const arg=text.replace(/^\/ns(?:@\w+)?/i,'').trim();
  const cfg=config(await read(db));
  if(!arg)return star(env);
  if(arg.toLowerCase()==='off'){
    cfg.active=cfg.active.filter(id=>id!=='ns');
    delete cfg.states.ns;
    await db.prepare('INSERT OR REPLACE INTO bot_settings(k,v) VALUES(?,?)').bind(key,JSON.stringify(cfg)).run();
    return reply('已关闭 NodeSeek 监听');
  }
  const words=split(arg);
  if(!words.length||words.length>30||words.some(w=>w.length>80))return reply('请输入 1 至 30 个关键词，每个最多 80 字符。');
  if(cfg.active.some(id=>id!=='ns'))return reply('正在使用多站订阅，请用 /star 管理共享关键词。');
  const {posts,source,error}=await feed();
  cfg.active=['ns'];
  cfg.words=words;
  cfg.states.ns={last:posts?.at(-1).id??null,status:error||source+' 正常'};
  await db.prepare('INSERT OR REPLACE INTO bot_settings(k,v) VALUES(?,?)').bind(key,JSON.stringify(cfg)).run();
  return reply('已保存：'+words.join('、')+'\n'+(error?error+'。每分钟重试。':'NodeSeek 监听已开启。')+'\n/star 管理多站订阅');
}

async function checkSite(env,cfg,id){
  const {posts,source,error}=await loadSite(id);
  const old=cfg.states[id]?.last;
  if(error)return {last:old??null,status:error+'，重试中'};
  const [name,host,prefix,suffix]=sites[id];
  let failed=false;
  for(const post of posts){
    if(old==null||post.id<=old)continue;
    const hits=cfg.words.filter(w=>post.title.toLowerCase().includes(w));
    if(!hits.length)continue;
    const url='https://'+host+prefix+post.id+suffix;
    const text='🔔 '+name+'   ·   新帖提醒\n\n'+post.title.slice(0,1200)+'\n\n🔎 '+hits.join(' · ');
    try{
      await deliverOnce(env,(id==='ns'?'nodeseek':id)+':'+post.id,'sendMessage',{
      chat_id:env.ENV_ADMIN_UID,text,link_preview_options:{is_disabled:true},
      reply_markup:{inline_keyboard:[[{text:'阅读原帖 ↗',url},button('管理订阅','open')]]}
    });
    }catch(e){
      if(!(e instanceof TelegramError)||e.retryable)throw e;
      console.warn('Subscription delivery requires review',id,post.id);
      failed=true;
    }
  }
  return {last:Math.max(old||0,posts.at(-1).id),status:failed?'部分推送异常，请检查日志':source+' 正常'};
}

export async function pollNodeSeek(env){
  const db=env.TG_BOT_DB;
  const raw=await read(db);
  const cfg=config(raw);
  if(!cfg.words.length||!cfg.active.length)return;
  const before=JSON.stringify(raw);
  await Promise.all(cfg.active.map(async id=>{
    try{cfg.states[id]=await checkSite(env,cfg,id);}
    catch(e){cfg.states[id]={...cfg.states[id],status:'推送异常，请检查日志'};console.warn('Subscription',id,e.name);}
  }));
  const after=JSON.stringify(cfg);
  if(after!==before)await db.prepare('UPDATE bot_settings SET v=? WHERE k=? AND v=?').bind(after,key,before).run();
}

export async function webSubscriptions(env,body){
  const db=env.TG_BOT_DB;
  const cfg=config(await read(db));
  if(body.action==='subscriptions-save'){
    const {active,keywords}=body;
    if(!Array.isArray(active)||!active.every(id=>ids.includes(id))||typeof keywords!=='string')
      return {error:'站点或关键词格式错误'};
    const words=split(keywords);
    if(words.length>30||words.some(w=>w.length>80))return {error:'最多 30 个关键词，每个最多 80 字符。'};
    cfg.words=words;
    cfg.active=ids.filter(id=>active.includes(id));
    for(const id of ids)if(!words.length||!cfg.active.includes(id))delete cfg.states[id];
    await db.prepare('INSERT OR REPLACE INTO bot_settings(k,v) VALUES(?,?)').bind(key,JSON.stringify(cfg)).run();
  }
  return {words:cfg.words,sites:ids.map(id=>({
    id,name:sites[id][0],enabled:cfg.active.includes(id),
    status:!cfg.active.includes(id)?'未启用':!cfg.words.length?'等待关键词':cfg.states[id]?.status||'等待首次检查'
  }))};
}
