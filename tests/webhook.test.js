import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
test('rejects missing secret',async()=>assert.equal((await worker.fetch(new Request('https://example.com/endpoint',{method:'POST'}),{})).status,403));
test('rejects GET',async()=>assert.equal((await worker.fetch(new Request('https://example.com/endpoint'),{})).status,405));
test('rejects unconfigured worker',async()=>assert.equal((await worker.fetch(new Request('https://example.com/endpoint',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':'test'}}),{ENV_BOT_SECRET:'test'})).status,503));
