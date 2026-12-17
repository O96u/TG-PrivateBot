import {telegram} from '../telegram.js';
import {question,fruitPNG,names} from './fruit.js';
import {rate} from './store.js';
import {verificationUntil} from '../admin-menu.js';
import {isBlocked} from '../database.js';
// Store answer separately from callback tokens, reusing existing D1 schema.
export async function promptPicture(env,uid){
 if(!await rate(env,'picture:'+uid,3,300000))return;
 const q=question(),nonce=crypto.randomUUID().replaceAll('-',''),answer=q.options.indexOf(q.target);
 const value=JSON.stringify({nonce,answer,expires:Date.now()+300000});
 await env.TG_BOT_DB.prepare('INSERT INTO bot_settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind('picture:'+uid,value).run();
 const form=new FormData();form.set('chat_id',uid);form.set('photo',new Blob([fruitPNG(q.target)],{type:'image/png'}),'challenge.png');form.set('caption','为防止广告骚扰，请选择图片中的水果。验证通过后请重新发送消息。');form.set('reply_markup',JSON.stringify({inline_keyboard:[q.options.slice(0,2).map((n,i)=>({text:names[n],callback_data:'pic:'+nonce+':'+i})),q.options.slice(2).map((n,i)=>({text:names[n],callback_data:'pic:'+nonce+':'+(i+2)}))]}));
 await telegram(env,'sendPhoto',form);
}
export async function pictureCallback(env,q,cfg){
 const uid=String(q.from?.id||'');if(!uid||q.message?.chat?.type!=='private'||String(q.message.chat.id)!==uid)return;
 const ack=text=>telegram(env,'answerCallbackQuery',{callback_query_id:q.id,text}).catch(()=>{});
 const m=/^pic:([a-f0-9]{32}):([0-3])$/.exec(q.data||'');
 if(!m||cfg.mode!=='picture'||await isBlocked(env,uid))return ack('验证不可用');
 const key='picture:'+uid;const row=await env.TG_BOT_DB.prepare('SELECT v FROM bot_settings WHERE k=?').bind(key).first();if(!row)return ack('题目已失效，请重新发送消息');
 let c;try{c=JSON.parse(row.v);}catch{return ack('题目已失效');}
 if(c.nonce!==m[1]||c.expires<=Date.now())return ack('题目已失效，请重新发送消息');
 const correct=c.answer===Number(m[2]);
 if(correct){
 const now=Date.now();const results=await env.TG_BOT_DB.batch([env.TG_BOT_DB.prepare("UPDATE bot_users SET verified_until=? WHERE uid=? AND blocked=0 AND EXISTS (SELECT 1 FROM bot_settings WHERE k=? AND v=?)").bind(verificationUntil(cfg,now),uid,key,row.v),env.TG_BOT_DB.prepare('DELETE FROM bot_settings WHERE k=? AND v=?').bind(key,row.v)]);
 if(!results[0].meta.changes)return ack('题目已失效');
 }else{const result=await env.TG_BOT_DB.prepare('DELETE FROM bot_settings WHERE k=? AND v=?').bind(key,row.v).run();if(!result.meta.changes)return ack('题目已失效');}
 await ack(correct?'验证成功':'答案错误');
 await telegram(env,'editMessageReplyMarkup',{chat_id:uid,message_id:q.message.message_id,reply_markup:{inline_keyboard:[]}}).catch(()=>{});
 if(correct)return telegram(env,'sendMessage',{chat_id:uid,text:'✅ 验证成功，请重新发送你的消息。'});
 await telegram(env,'sendMessage',{chat_id:uid,text:'答案错误，请重新发送消息获取下一题（每 5 分钟最多 3 次出题）。'});
}
