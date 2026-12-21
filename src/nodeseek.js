import {telegram} from './telegram.js';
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

export async function watchCommand(env,text){
  const db=env.TG_BOT_DB;
  const reply=text=>telegram(env,'sendMessage',{chat_id:env.ENV_ADMIN_UID,text});
  const arg=text.replace(/^\/ns(?:@\w+)?/i,'').trim();
  if(!arg){
    const cfg=await read(db);
    return reply('NodeSeek 监听：'+(cfg?.words.join('、')||'已关闭')+(cfg?'\n'+(cfg.status||'等待检查'):'')+'\n设置或替换：/ns surge, VPS\n关闭：/ns off');
  }
  if(arg.toLowerCase()==='off'){
    await db.prepare('DELETE FROM bot_settings WHERE k=?').bind(key).run();
    return reply('已关闭 NodeSeek 监听');
  }
  const words=[...new Set(arg.split(/[,，、\n]/).map(w=>w.trim().toLowerCase()).filter(Boolean))];
  if(!words.length||words.length>30||words.some(w=>w.length>80))return reply('请输入 1 至 30 个关键词，每个最多 80 字符，用逗号分隔。');
  const {posts,source,error}=await feed();
  const last=posts?.at(-1).id??null;
  const status=error||source+' 正常';
  await db.prepare('INSERT OR REPLACE INTO bot_settings(k,v) VALUES(?,?)').bind(key,JSON.stringify({words,last,status})).run();
  if(error)return reply('已保存：'+words.join('、')+'\n'+error+'。每分钟自动重试，首次成功后开始监听。');
  return reply('每分钟检查 NodeSeek 新帖，标题包含任一关键词时推送：'+words.join('、'));
}

export async function pollNodeSeek(env){
  const db=env.TG_BOT_DB;
  const cfg=await read(db);
  if(!cfg)return;
  async function save(last,status){
    if(last===cfg.last&&status===cfg.status)return;
    await db.prepare('UPDATE bot_settings SET v=? WHERE k=? AND v=?')
      .bind(JSON.stringify({...cfg,last,status}),key,JSON.stringify(cfg)).run();
  }
  const {posts,source,error}=await feed();
  if(error)return save(cfg.last,error+'，自动重试中');
  const status=source+' 正常';
  const last=posts.at(-1).id;
  if(cfg.last===null||last<=cfg.last)return save(cfg.last??last,status);
  for(const {id,title} of posts){
    if(id<=cfg.last||!cfg.words.some(w=>title.toLowerCase().includes(w)))continue;
    try{
      await deliverOnce(env,'nodeseek:'+id,'sendMessage',{
        chat_id:env.ENV_ADMIN_UID,text:'NodeSeek 新帖\n'+title.slice(0,3500)+'\nhttps://www.nodeseek.com/post-'+id+'-1'
      });
    }catch(e){
      if(e.retryable||e.name!=='Error'||!('uncertain' in e))throw e;
      console.warn('NodeSeek delivery requires review',id);
    }
  }
  await save(last,status);
}
