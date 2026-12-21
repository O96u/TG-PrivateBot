import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {subscriptionsPanel,parseTopics,webSubscriptions,pollNodeSeek,parseFeed} from '../src/nodeseek.js';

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
  const set=active=>webSubscriptions(env,{action:'subscriptions-save',active,keywords:'surge，拼车'});
  await set(['ns']);
  await pollNodeSeek(env);
  titles.push('other','<![CDATA[SuRGe 拼车]]>','拼车 &amp; test');
  await pollNodeSeek(env);
  await pollNodeSeek(env);
  await set([]);
  titles.push('surge');
  await pollNodeSeek(env);
  assert.equal(sent.length,2);
  assert.match(sent[0].text,/SuRGe 拼车/);
  assert.match(sent[0].reply_markup.inline_keyboard[0][0].url,/post-3-1/);
  assert.match(sent[1].text,/拼车 & test/);
  assert.throws(()=>parseFeed('<html/>'));
  offline=true;
  await set(['ns']);
  await pollNodeSeek(env);
  page='<a href="/post-10-1">surge old</a>';
  await pollNodeSeek(env);
  assert.equal(sent.length,2);
  page+='<a href="/post-11-1"><span>Surge new</span></a>';
  await pollNodeSeek(env);
  assert.match(sent.at(-1).text,/Surge new/);
  await subscriptionsPanel(env);
  assert.match(sent.at(-1).text,/首页 正常/);
  db.close();
});
test('site formats and host filtering',()=>{
  for(const [site,href] of [['sb','/t/42/'],['let','https://lowendtalk.com/discussion/42/test'],['nl','/t/topic/42'],['ld','/t/foo/42'],['v2','/t/42#reply2']]){
    assert.deepEqual(parseTopics(site,'<a href="'+href+'">A &amp; B</a>'),[{id:42,title:'A & B'}]);
  }
  assert.throws(()=>parseTopics('sb','<a href="https://example.org/t/42/">Other</a>'));
  assert.equal(parseTopics('ld',JSON.stringify({topic_list:{topics:[{id:11,title:'topic'}]}}))[0].id,11);
});

test('old configuration, shared words and independent progress',async t=>{
  const db=new DatabaseSync(':memory:');
  db.exec('CREATE TABLE bot_settings(k TEXT PRIMARY KEY,v TEXT); CREATE TABLE bot_delivery(k TEXT PRIMARY KEY,status TEXT,created INTEGER,result_id INTEGER)');
  db.prepare('INSERT INTO bot_settings VALUES(?,?)').run('nodeseek:watch',JSON.stringify({words:['old'],last:12}));
  const env={ENV_ADMIN_UID:'42',TG_BOT_DB:{
    prepare:sql=>({bind:(...args)=>({first:()=>db.prepare(sql).get(...args),run:()=>db.prepare(sql).run(...args)})}),
    batch:rows=>rows.map(r=>r.run())
  }};
  const sent=[];
  let id=7;
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    if(url.includes('v2ex.com'))return Response.json([{id,title:'Surge'}]);
    if(!url.includes('api.telegram.org'))return new Response('',{status:503});
    sent.push(JSON.parse(opts.body));
    return Response.json({ok:true,result:{message_id:sent.length}});
  });
  await subscriptionsPanel(env,'surge');
  await subscriptionsPanel(env,'',{data:'sub:all',id:'1',message:{message_id:2}});
  await pollNodeSeek(env);
  id++;
  await pollNodeSeek(env);
  await pollNodeSeek(env);
  const cfg=JSON.parse(db.prepare('SELECT v FROM bot_settings').get().v);
  assert.equal(cfg.states.ns.last,12);
  assert.equal(cfg.states.v2.last,8);
  assert.deepEqual(cfg.words,['old','surge']);
  assert.equal(sent.filter(m=>m.text?.includes('🔔')).length,1);
  await subscriptionsPanel(env,'del old');
  assert.doesNotMatch(sent.at(-1).text,/old/);
  db.close();
});

test('web /start authenticates, validates and shares subscription settings',async()=>{
  const {startPage}=await import('../src/pages/start.js');
  const db=new DatabaseSync(':memory:');
  db.exec('CREATE TABLE bot_settings(k TEXT PRIMARY KEY,v TEXT)');
  const env={ENV_BOT_TOKEN:'test',ENV_ADMIN_UID:'42',TG_BOT_DB:{
    prepare:sql=>({bind:(...args)=>({first:()=>db.prepare(sql).get(...args),run:()=>db.prepare(sql).run(...args)})})
  }};
  const url='https://example.org/start';
  const html=await (await startPage(new Request(url),env)).text();
  assert.match(html,/多站新帖订阅/);
  new Function(html.match(/<script>([\s\S]+?)<\/script>/)[1]);
  const post=(body,token='test')=>startPage(new Request(url,{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify(body)}),env);
  const save={action:'subscriptions-save',active:['ns','ld'],keywords:'Surge，surge\n拼车'};
  assert.equal((await post(save,'wrong')).status,403);
  assert.equal((await post({...save,active:['other']})).status,400);
  assert.equal((await post(save)).status,200);
  const data=await (await post({action:'subscriptions'})).json();
  assert.equal(data.sites.length,6);
  assert.deepEqual(data.sites.filter(s=>s.enabled).map(s=>s.id),save.active);
  assert.deepEqual(data.words,['surge','拼车']);
  assert.deepEqual(JSON.parse(db.prepare('SELECT v FROM bot_settings').get().v).active,save.active);
  db.close();
});

test('admin ordinary messages and retired commands do not open menus',async t=>{
  const {processUpdate}=await import('../src/index.js');
  const env={ENV_ADMIN_UID:'42',TG_BOT_DB:{prepare:()=>({bind:()=>({first:()=>null})})}};
  const network=t.mock.method(globalThis,'fetch',async()=>Response.json({ok:true,result:{}}));
  for(const text of ['123','456','你好','/star','/star surge','/ns','/sub',undefined]){
    await processUpdate(env,{message:{text,chat:{type:'private',id:42},from:{id:42}}});
  }
  assert.equal(network.mock.callCount(),0);
});

test('current and legacy subscription buttons return to main menu in place',async t=>{
  const {processUpdate}=await import('../src/index.js');
  const stmt={bind:()=>stmt,first:()=>({n:0}),all:()=>({results:[]}),run:()=>{}};
  const env={ENV_ADMIN_UID:'42',TG_BOT_DB:{prepare:()=>stmt}};
  const edits=[];
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    if(url.endsWith('/editMessageText'))edits.push(JSON.parse(opts.body));
    return Response.json({ok:true,result:true});
  });
  const click=(data,reply_markup)=>processUpdate(env,{callback_query:{id:'q',from:{id:42},data,message:{chat:{id:42,type:'private'},message_id:9,reply_markup}}});
  for(const data of ['sub:open','star:open']){
    await click(data,{inline_keyboard:[[{text:'⭐ 新帖订阅',callback_data:data}]]});
    const panel=edits.at(-1);
    assert.equal(panel.message_id,9);
    const keys=panel.reply_markup.inline_keyboard.flat();
    assert.ok(keys.some(b=>b.callback_data==='sub:ns'));
    assert.ok(keys.every(b=>!b.callback_data.startsWith('star:')));
    await click(keys.find(b=>b.text.includes('返回主菜单')).callback_data,panel.reply_markup);
    assert.equal(edits.at(-1).message_id,9);
    assert.ok(edits.at(-1).reply_markup.inline_keyboard.flat().some(b=>b.callback_data==='sub:open'));
  }
});
