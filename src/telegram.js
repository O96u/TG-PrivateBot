export async function telegram(env,method,body) {
  const response = await fetch('https://api.telegram.org/bot'+env.ENV_BOT_TOKEN+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error('Telegram API failed: '+method);
  return result.result;
}
