import test from 'node:test';import assert from 'node:assert/strict';import {settings,verificationUntil,callback} from '../src/admin-menu.js';import {seal,unseal} from '../src/security/secrets.js';
const env={ENV_BOT_TOKEN:'test',ENV_ADMIN_UID:'123',TG_BOT_DB:{prepare:()=>({all:async()=>({results:[]})})}};
test('default settings',async()=>{const c=await settings(env);assert.equal(c.mode,'picture');assert.equal(c.ad,true);assert.equal(c.days,30);assert.equal(verificationUntil(c,0),2592000000);});
test('admin callback rejects guests before DB access',async()=>{await callback({...env,TG_BOT_DB:{prepare(){throw Error('unexpected');}}},{from:{id:124},message:{chat:{id:124,type:'private'}},data:'ad'});});
test('Turnstile secret encryption round trip',async()=>{const value=await seal(env,'secret-test');assert.ok(!value.includes('secret-test'));assert.equal(await unseal(env,value),'secret-test');await assert.rejects(()=>unseal({...env,ENV_BOT_TOKEN:'other'},value));});
