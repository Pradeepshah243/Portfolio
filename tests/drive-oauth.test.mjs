import test from "node:test";
import assert from "node:assert/strict";
import {readOAuthReturn,waitForOAuthPopup,relayOAuthReturn} from "../src/drive-oauth.mjs";
const state="a".repeat(43);
const fakeWindow=(origin="https://rautpradeep.com.np",bc=BroadcastChannel)=>{
 const listeners=new Set();
 return {location:{origin},opener:null,BroadcastChannel:bc,addEventListener:(name,fn)=>listeners.add(fn),removeEventListener:(name,fn)=>listeners.delete(fn),emit:event=>{for(const fn of listeners)fn(event)}};
};
test("OAuth popup accepts only a valid state and removes the callback code from normal navigation flow",()=>{
 assert.deepEqual(readOAuthReturn("?code=code1&state="+state),{code:"code1",state});
 assert.equal(readOAuthReturn("?code=code1&state=bad"),null);
 assert.match(readOAuthReturn("?error=access_denied&state="+state).error,/cancelled/);
 assert.equal(readOAuthReturn("?state="+state),null);
});
test("same-origin BroadcastChannel returns OAuth code and acknowledges without an opener",async()=>{
 const win=fakeWindow(),returned=fakeWindow(),popup={postMessage(){assert.fail("COOP isolated popup")}};
 const connection=waitForOAuthPopup(win,popup,state,{timeoutMs:2500});
 let acked;
 const ack=new Promise(resolve=>acked=resolve);
 const stop=relayOAuthReturn(returned,{state,code:"mock-code"},acked);
 try{assert.deepEqual(await connection.promise,{state,code:"mock-code"});await ack}finally{stop()}
});
test("cross-origin opener messaging accepts only the expected popup, allowed origin, and exact state",async()=>{
 const win=fakeWindow("https://www.rautpradeep.com.np",null);
 let ack;
 const popup={postMessage:(data,origin)=>{ack={data,origin}}};
 const connection=waitForOAuthPopup(win,popup,state,{timeoutMs:2000});
 const message={kind:"portfolio-drive-return",state,code:"mock-code"};
 win.emit({data:message,source:popup,origin:"https://evil.test"});
 win.emit({data:message,source:{},origin:"https://rautpradeep.com.np"});
 win.emit({data:{...message,state:"z".repeat(43)},source:popup,origin:"https://rautpradeep.com.np"});
 assert.equal(ack,undefined);
 win.emit({data:message,source:popup,origin:"https://rautpradeep.com.np"});
 assert.deepEqual(await connection.promise,{state,code:"mock-code"});
 assert.deepEqual(ack,{data:{kind:"portfolio-drive-ack",state},origin:"https://rautpradeep.com.np"});
});
test("cancelling the connection releases the popup listener",async()=>{
 const win=fakeWindow(),popup={};
 const c=waitForOAuthPopup(win,popup,state,{timeoutMs:1000});
 c.cancel();await assert.rejects(c.promise,/cancelled/);
});
