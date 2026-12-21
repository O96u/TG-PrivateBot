import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {watchCommand,pollNodeSeek,parseFeed} from '../src/nodeseek.js';

test('NodeSeek subscription, filtering, cursor and opt out',async t=>{
  const db=new DatabaseSync(':memory:');
  db.exec('CREATE TABLE bot_settings(k TEXT PRIMARY KEY,v TEXT); CREATE TABLE bot_delivery(k TEXT PRIMARY KEY,status TEXT,created INTEGER,result_id INTEGER)');
  const env={ENV_ADMIN_UID:'42',TG_BOT_DB:{
    prepare:sql=>({bind:(...args)=>({first:()=>db.prepare(sql).get(...args),run:()=>db.prepare(sql).run(...args)})}),
    batch:rows=>rows.map(r=>r.run())
  }};
  const titles=['surge old'],sent=[];
  let offline=false,page="";
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    if(offline&&!url.includes('api.telegram.org'))return new Response(page,{status:page&&url.includes('www.nodeseek.com')?200:503});
    if(url.includes('rss.nodeseek.com'))return new Response(titles.map((title,i)=>'<item><title>'+title+'</title><link>https://www.nodeseek.com/post-'+(i+1)+'-1</link></item>').join(''));
    sent.push(JSON.parse(opts.body));
    return Response.json({ok:true,result:{message_id:sent.length}});
  });
  await watchCommand(env,'/ns surge，拼车');
  titles.push('other','<![CDATA[SuRGe 拼车]]>','拼车 &amp; test');
  await pollNodeSeek(env);
  await pollNodeSeek(env);
  await watchCommand(env,'/ns off');
  titles.push('surge');
  await pollNodeSeek(env);
  assert.equal(sent.length,4);
  assert.match(sent[1].text,/SuRGe 拼车\n.*post-3-1/);
  assert.match(sent[2].text,/拼车 & test/);
  assert.throws(()=>parseFeed('<html/>'));
  offline=true;
  await watchCommand(env,'/ns surge');
  assert.match(sent.at(-1).text,/已保存.*surge/);
  await pollNodeSeek(env);
  page='<a href="/post-10-1">surge old</a>';
  await pollNodeSeek(env);
  assert.equal(sent.length,5);
  page+='<a href="/post-11-1"><span>Surge new</span></a>';
  await pollNodeSeek(env);
  assert.match(sent.at(-1).text,/Surge new/);
  await watchCommand(env,'/ns');
  assert.match(sent.at(-1).text,/首页 正常/);
  db.close();
});
