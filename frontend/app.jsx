import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Turnstile} from '@marsidev/react-turnstile';
import WebApp from '@twa-dev/sdk';
import {closeTelegram} from './telegram-bridge.js';
const root=document.getElementById('app'),config=root.dataset;
const project='https://github.com/O96u/TG-PrivateBot';
const rawInitData=new URLSearchParams(location.hash.slice(1)).get('tgWebAppData')||'';
const notes=[['直接说明来意','初次私聊请直接说明来意，不用只发「在吗」。'],['欢迎友好交流','欢迎技术交流、友链与合作，谢绝广告推销。'],['请给回复一点时间','看到消息后会尽快回复，请稍作等待 🌙']];
const errors={'110100':'Site Key 无效','110110':'找不到 Site Key','110200':'当前域名未获授权','200500':'Cloudflare 验证框架无法加载','110600':'验证超时','110620':'操作超时'};
function Shield(){return <span className="shield" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3Z"/><path d="m8 12 3 3 5-6"/></svg></span>;}
function Footer({sdk}){return <footer><a href={project} target="_blank" rel="noreferrer noopener" onClick={e=>{if(sdk?.openLink){try{sdk.openLink(project);e.preventDefault();}catch{}}}}><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .75a11.25 11.25 0 0 0-3.56 21.92c.56.1.77-.24.77-.54v-2.1c-3.13.68-3.79-1.33-3.79-1.33-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.69.08-.69 1.13.08 1.72 1.16 1.72 1.16 1 1.72 2.63 1.22 3.27.94.1-.73.39-1.22.71-1.5-2.5-.28-5.13-1.25-5.13-5.57 0-1.23.44-2.24 1.16-3.03-.12-.28-.5-1.43.11-2.99 0 0 .95-.3 3.1 1.16a10.8 10.8 0 0 1 5.64 0c2.15-1.46 3.1-1.16 3.1-1.16.61 1.56.23 2.71.11 2.99.72.79 1.16 1.8 1.16 3.03 0 4.33-2.64 5.28-5.15 5.56.4.35.76 1.03.76 2.08v3.1c0 .3.2.65.77.54A11.25 11.25 0 0 0 12 .75Z"/></svg> TG-PrivateBot</a></footer>;}
function Etiquette(){return <section className="etiquette"><h2>来信礼仪 <span>✦</span></h2><ol>{notes.map(([title,desc],i)=><li key={title}><span>{String(i+1).padStart(2,'0')}</span><div><strong>{title}</strong><p>{desc}</p></div></li>)}</ol></section>;}
async function api(path,body){const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),20000);try{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:ctrl.signal,cache:'no-store'});if(!r.ok)throw Error((await r.text()).slice(0,160)||'HTTP '+r.status);return r;}finally{clearTimeout(timer);}}
function sdkInstance(){return window.Telegram?.WebApp||WebApp;}
function closeApp(){return closeTelegram(window,sdkInstance());}
function useTelegram(enabled){
 const sdk=enabled?sdkInstance():null;
 const initData=enabled?(sdk?.initData||rawInitData):'';
 useEffect(()=>{if(!enabled)return;try{sdk?.ready();}catch{}},[enabled,sdk]);
 return {sdk,initData,ready:true};
}
function Status({kind='neutral',children}){return <div className={'status '+kind} role="status" aria-live="polite">{children}</div>;}
function Verify({diagnostic=false,embedded=false,verification=null,onVerified}){
 const {sdk,initData,ready}=useTelegram(!diagnostic);
 const siteKey=verification?.siteKey||config.siteKey,nonce=verification?.nonce||config.challenge;
 const [status,setStatus]=useState('正在加载安全验证…'),[kind,setKind]=useState('neutral'),[attempt,setAttempt]=useState(0);
 const [busy,setBusy]=useState(false),[done,setDone]=useState(false),[loaded,setLoaded]=useState(false);
 const working=useRef(false),finished=useRef(false);
 const allowed=diagnostic||!!initData;
 const fail=msg=>{if(finished.current||working.current)return;setKind('error');setStatus(msg);};
 useEffect(()=>{if(!ready||!allowed||loaded||done||busy)return;const t=setTimeout(()=>fail('Cloudflare 验证组件加载超时，请重试。'),20000);return()=>clearTimeout(t);},[attempt,ready,allowed,loaded,done,busy]);
 async function success(token){if(!allowed||working.current||finished.current)return;if(diagnostic){finished.current=true;setDone(true);setKind('success');setStatus('组件已返回 Token（仅诊断，未进行服务端验证）。');return;}working.current=true;setBusy(true);setKind('neutral');setStatus('正在确认验证结果…');try{await api('/verify',{initData,nonce,token});finished.current=true;setDone(true);setKind('success');setStatus('验证成功！请返回 Telegram 继续聊天。');if(embedded)onVerified?.();else setTimeout(()=>closeApp(),800);}catch(e){setKind('error');setStatus('验证未通过：'+e.message+'。如挑战已过期，请关闭后重新打开。');}finally{working.current=false;setBusy(false);}}
 function retry(){if(working.current||finished.current)return;setKind('neutral');setStatus('正在重新加载…');setLoaded(false);setAttempt(a=>a+1);}
 const options=React.useMemo(()=>({theme:'auto',size:'flexible',language:'zh-CN',retry:'auto',...(diagnostic?{}:{action:'privatebot_verify',cData:nonce})}),[diagnostic,nonce]);
 const content=<>
 {!ready&&!allowed?<Status>正在读取 Telegram 身份…</Status>:!allowed?<Status kind="error">请从 Telegram 机器人获取验证入口。</Status>:<><div className="widget" hidden={done}><Turnstile key={attempt} siteKey={siteKey} options={options} onWidgetLoad={()=>{setLoaded(true);if(!working.current&&!finished.current){setKind('neutral');setStatus('请完成安全检查。');}}} onSuccess={success} onError={code=>{setLoaded(false);fail((errors[String(code)]||'验证组件暂时不可用')+'（'+String(code||'unknown')+'）。'+(String(code)==='110200'?' 请管理员在 Turnstile 小组件中授权 '+location.hostname+'。':''));}} onExpire={()=>fail('验证已过期，请重新尝试。')} onTimeout={()=>fail('验证超时，请重新尝试。')} scriptOptions={{onError:()=>fail('Cloudflare 官方脚本加载失败，请检查当前域名或网络。')}}/></div><Status kind={kind}>{status}</Status></>}
 {kind==='error'&&allowed&&!done&&<button disabled={busy} onClick={retry}>重新尝试</button>}
 </>;
 if(embedded)return <section className="inline-verify"><h2>安全验证</h2>{content}</section>;
 return <main><div className="eyebrow">TG-PrivateBot · {diagnostic?'组件诊断':'安全中心'}</div><Shield/><h1>{diagnostic?'Turnstile 加载诊断':'安全验证'}</h1><p className="intro">{diagnostic?'只测试组件加载，不会修改任何用户的验证状态。':'完成一次安全验证，即可返回聊天继续发送消息。'}</p>{content}
 {diagnostic?<div className="diag"><a href="/turnstile-test">官方测试 Key</a><a href="/turnstile-test?key=configured">项目 Site Key</a></div>:<><button className="secondary" onClick={()=>{if(!closeApp()){setKind('neutral');setStatus('请点击 Telegram 顶部的 × 返回聊天。');}}}>返回聊天</button><Etiquette/></>}<Footer sdk={sdk}/></main>;
}
function Panel(){
 const passive=new URLSearchParams(location.search).get('from')==='chat';
 const {sdk,initData,ready}=useTelegram(true);
 const [info,setInfo]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{if(!ready)return;if(!initData){setError('请在 Telegram 中打开个人面板。');return;}let active=true;api('/panel',{action:'status',initData}).then(r=>r.json()).then(d=>{if(active)setInfo(d);}).catch(()=>{if(active)setError('无法读取个人状态，请重新打开。');});return()=>{active=false;};},[ready,initData]);
 const v=info?.verification;
 async function pictureAction(action,index){if(busy)return;setBusy(true);setError('');try{const r=await api('/panel',{action,initData,...(action==='picture-answer'?{nonce:v.nonce,index}:{})});const next=await r.json();setInfo(next);if(!next.needsVerification&&!next.blocked&&passive)setTimeout(()=>closeApp(),800);}catch{setError('操作失败或请求过于频繁，请稍后重试。');}finally{setBusy(false);}}
 async function menuAction(){if(busy||!info?.admin)return;setBusy(true);setError('');try{await api('/panel',{action:'menu',initData});setNotice('管理中心已发送，请返回聊天。');closeApp();}catch{setError('操作失败，请返回聊天发送 /start。');}finally{setBusy(false);}}
 function verified(){if(passive)setTimeout(()=>closeApp(),800);setError('');setNotice('验证成功，可以正常发送消息。');setInfo(old=>({...old,needsVerification:false,verification:null,message:'已通过验证，可以正常发送消息。'}));}
 return <main><div className="eyebrow">TG-PrivateBot · 私信助手</div><Shield/><h1>{passive?'安全验证':'个人面板'}</h1><p className="intro">{passive?'验证后将自动处理暂存的首条来信。':'欢迎来信，期待与你交流。'}</p><Status kind={error||info?.blocked?'error':notice||info&&!info.needsVerification?'success':'neutral'}>{error||notice||info?.message||'正在读取个人状态…'}</Status>
 {info?.admin&&<button onClick={menuAction} disabled={busy}>{busy?'处理中…':'打开管理中心'}</button>}
 {info?.needsVerification&&!v&&<button onClick={()=>location.reload()}>刷新验证状态</button>}
 {info?.needsVerification&&v?.mode==='turnstile'&&<Verify key={v.nonce} embedded verification={v} onVerified={verified}/>}
 {info?.needsVerification&&v?.mode==='picture'&&<section className="inline-verify"><h2>安全验证</h2>{v.image&&<><img className="picture-question" src={v.image} alt="水果验证图片"/><div className="picture-options">{v.options.map((name,i)=><button key={i} disabled={busy} onClick={()=>pictureAction('picture-answer',i)}>{name}</button>)}</div></>}{v.retry&&<button disabled={busy} onClick={()=>pictureAction('picture-new')}>{busy?'正在出题…':'换一张图片'}</button>}</section>}
 <Etiquette/><button className="secondary" onClick={()=>{if(!closeApp())setNotice('请点击 Telegram 顶部的 × 返回聊天。');}}>返回聊天</button><Footer sdk={sdk}/></main>;
}
createRoot(root).render(config.mode==='panel'?<Panel/>:<Verify diagnostic={config.mode==='diagnostic'}/>);
