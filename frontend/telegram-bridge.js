// Native Telegram close event is independent of user authentication.
export function closeTelegram(win,sdk){
 try{if(typeof sdk?.close==='function'&&(win.TelegramWebviewProxy||win.external?.notify||win.parent!==win)){sdk.close();return true;}}catch{}
 try{if(typeof win.TelegramWebviewProxy?.postEvent==='function'){win.TelegramWebviewProxy.postEvent('web_app_close','{}');return true;}}catch{}
 try{if(typeof win.Telegram?.WebView?.postEvent==='function'){win.Telegram.WebView.postEvent('web_app_close',false,{});return true;}}catch{}
 try{if(typeof win.external?.notify==='function'){win.external.notify(JSON.stringify({eventType:'web_app_close',eventData:{}}));return true;}}catch{}
 try{if(win.parent&&win.parent!==win){win.parent.postMessage(JSON.stringify({eventType:'web_app_close',eventData:{}}),'https://web.telegram.org');return true;}}catch{}
 // Native SDK may support other clients; never navigate the webview history.
 try{if(typeof sdk?.close==='function'&&sdk.initData){sdk.close();return true;}}catch{}
 return false;
}
