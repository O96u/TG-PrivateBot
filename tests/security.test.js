import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {verifyInitData} from '../src/security/init-data.js';
import {hasExternalLink} from '../src/security/antispam.js';
const token='test-only';
function fixture(now){const p=new URLSearchParams({auth_date:String(Math.floor(now/1000)),user:JSON.stringify({id:123,is_bot:false})});const key=createHmac('sha256','WebAppData').update(token).digest();p.set('hash',createHmac('sha256',key).update([...p].sort().map(([k,v])=>k+'='+v).join('\n')).digest('hex'));return p.toString();}
test('signed Telegram identity',async()=>{const now=Date.now();assert.equal(await verifyInitData(fixture(now),token,now),'123');});
test('tampered and expired identity rejected',async()=>{const now=Date.now();const p=new URLSearchParams(fixture(now));p.set('user','{"id":456}');assert.equal(await verifyInitData(p.toString(),token,now),null);assert.equal(await verifyInitData(fixture(now-600000),token,now),null);});
test('link detection',()=>{assert.equal(hasExternalLink({text:'正常咨询'}),false);assert.equal(hasExternalLink({text:'https://example.com'}),true);assert.equal(hasExternalLink({caption:'点击',caption_entities:[{type:'text_link'}]}),true);});
