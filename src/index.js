// Development only: guest forwarding intentionally disabled until strong verification.
import { telegram } from './telegram.js';
import { isBlocked, setBlock, getMap } from './database.js';
export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/endpoint') return new Response('Not found',{status:404});
    if (request.method !== 'POST') return new Response('Method not allowed',{status:405});
    if (!env.ENV_BOT_SECRET || request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.ENV_BOT_SECRET) return new Response('Forbidden',{status:403});
    if (!env.ENV_BOT_TOKEN || !env.ENV_ADMIN_UID || !env.TG_BOT_DB) return new Response('Not configured',{status:503});
    try {
      const update = await request.json(), m = update.message;
      if (m?.chat?.type !== 'private' || !m.from || m.from.is_bot || String(m.chat.id) !== String(m.from.id)) return new Response('OK');
      const uid = String(m.from.id), admin = String(env.ENV_ADMIN_UID);
      const send = (chat_id,text) => telegram(env,'sendMessage',{chat_id,text});
      if (uid === admin) {
        if (m.text === '/start' || !m.reply_to_message) await send(admin,'管理指令：引用用户消息回复，或 /block /unblock /checkblock。');
        else {
          const guest = await getMap(env,m.reply_to_message.message_id);
          if (!guest) await send(admin,'未找到用户映射。');
          else if (m.text === '/block' || m.text === '/unblock') {
            await setBlock(env,guest,m.text === '/block');
            await send(admin,'已更新用户状态。');
          } else if (m.text === '/checkblock') await send(admin,await isBlocked(env,guest)?'已屏蔽':'未屏蔽');
          else if (await isBlocked(env,guest)) await send(admin,'用户已屏蔽。');
          else await telegram(env,'copyMessage',{chat_id:guest,from_chat_id:admin,message_id:m.message_id});
        }
      } else if (!await isBlocked(env,uid)) await send(uid,'安全验证功能升级中，暂不接收新消息。');
      return new Response('OK');
    } catch { return new Response('Processing failed',{status:500}); }
  }
};
