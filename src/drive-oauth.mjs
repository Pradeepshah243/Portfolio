// OAuth code is returned to the already-signed-in dashboard, without saving an owner token in browser storage.
// State is generated and bound to the owner server-side. Both cross-window transports check this exact state.
const PORTFOLIO_ORIGINS=["https://www.rautpradeep.com.np","https://rautpradeep.com.np"];
const STATE=/^[A-Za-z0-9_-]{43}$/;
const allowedOrigin=(origin,local)=>origin===local||PORTFOLIO_ORIGINS.includes(origin);
const channelName=state=>"portfolio-drive-oauth-"+state;
function createChannel(win,state){try{return new win.BroadcastChannel(channelName(state))}catch{return null}}
export function readOAuthReturn(search){
 const p=new URLSearchParams(search),state=p.get("state"),code=p.get("code"),error=p.get("error");
 if(!STATE.test(state||""))return null;
 if(code&&code.length<=4096)return {state,code};
 if(error)return {state,error:"Google connection was cancelled or permission was denied."};
 return null;
}
export function waitForOAuthPopup(win,popup,state,{timeoutMs=540000}={}){
 if(!STATE.test(state||""))throw Error("Invalid OAuth state.");
 let cancel;
 const promise=new Promise((resolve,reject)=>{
  const channel=createChannel(win,state);
  let done=false,timer;
  function cleanup(){win.removeEventListener("message",fromWindow);channel?.close();clearTimeout(timer)}
  function accept(data,reply){
   if(done||data?.kind!=="portfolio-drive-return"||data.state!==state)return;
   if((typeof data.code!=="string"||!data.code||data.code.length>4096)&&!data.error)return;
   done=true;try{reply({kind:"portfolio-drive-ack",state})}catch{}
   cleanup();if(data.error)reject(Error("Google connection was cancelled or permission was denied."));
   else resolve({state,code:data.code});
  }
  function fromWindow(e){
   if(e.source!==popup||!allowedOrigin(e.origin,win.location.origin))return;
   accept(e.data,ack=>popup.postMessage(ack,e.origin));
  }
  win.addEventListener("message",fromWindow);
  if(channel)channel.onmessage=e=>accept(e.data,ack=>channel.postMessage(ack));
  cancel=(message="Google connection cancelled.")=>{if(done)return;done=true;cleanup();reject(Error(message))};
  timer=setTimeout(()=>cancel("Google connection timed out. Please try again."),timeoutMs);
 });
 return {promise,cancel:()=>cancel?.()};
}
export function relayOAuthReturn(win,result,onAck){
 if(!result)return ()=>{};
 const channel=createChannel(win,result.state);
 let done=false,timer,expiry;
 function cleanup(){win.removeEventListener("message",fromWindow);channel?.close();clearInterval(timer);clearTimeout(expiry)}
 function accept(data){if(done||data?.kind!=="portfolio-drive-ack"||data.state!==result.state)return;done=true;cleanup();onAck()}
 function fromWindow(e){if(e.source===win.opener&&allowedOrigin(e.origin,win.location.origin))accept(e.data)}
 win.addEventListener("message",fromWindow);
 if(channel)channel.onmessage=e=>accept(e.data);
 const send=()=>{
  const payload={kind:"portfolio-drive-return",...result};
  try{channel?.postMessage(payload)}catch{}
  for(const origin of new Set([win.location.origin,...PORTFOLIO_ORIGINS]))try{win.opener?.postMessage(payload,origin)}catch{}
 };
 send();timer=setInterval(send,350);
 // If no active dashboard receives it, leave the ordinary re-login fallback available.
 expiry=setTimeout(()=>{if(!done){done=true;cleanup()}},3500);
 return ()=>{done=true;cleanup()};
}
