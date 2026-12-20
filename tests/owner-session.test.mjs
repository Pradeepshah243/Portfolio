import test from "node:test";
import assert from "node:assert/strict";
import {api,signIn,signOut} from "../src/api.mjs";
import {runTravelUploadBatch} from "../src/travel-upload.mjs";

const response=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data});
const session=(n,expires_in=3600)=>({access_token:"access-"+n,refresh_token:"refresh-"+n,expires_in});

function mock(t,handler){
 const original=globalThis.fetch;
 globalThis.fetch=handler;
 t.after(()=>{globalThis.fetch=original});
}
const isLogin=url=>url.includes("grant_type=password");
const isRefresh=url=>url.includes("grant_type=refresh_token");
const login=()=>signIn("owner@example.invalid","mock-only");

test("refreshes near expiration before owner requests, serializes concurrent refreshes, and rotates tokens",async t=>{
 let refreshes=0,release;
 const requests=[];
 mock(t,async(url,opts)=>{
  if(isLogin(url))return response(session(1,1));
  if(isRefresh(url)){
   refreshes++;
   assert.deepEqual(JSON.parse(opts.body),{refresh_token:"refresh-"+refreshes});
   if(refreshes===1)await new Promise(r=>{release=r});
   return response(session(refreshes+1,refreshes===1?1:3600));
  }
  requests.push(opts.headers.Authorization);
  return response({success:true});
 });
 const token=await login();
 const a=api("/travel/admin",{token}),b=api("/drive/accounts",{token});
 assert.equal(refreshes,1);release();
 await Promise.all([a,b]);
 assert.equal(refreshes,1);
 assert.deepEqual(requests,["Bearer access-2","Bearer access-2"]);
 await api("/travel/admin",{token});
 assert.equal(refreshes,2);
 assert.equal(requests.at(-1),"Bearer access-3");
});

test("20-file batch continues through an expired token and retries only the rejected request",async t=>{
 let calls=0,refreshes=0,writes=0,accepted=[];
 mock(t,async(url,opts)=>{
  if(isLogin(url))return response(session(1));
  if(isRefresh(url)){
   assert.deepEqual(JSON.parse(opts.body),{refresh_token:"refresh-1"});refreshes++;return response(session(2));
  }
  calls++;
  if(calls===10){
   assert.equal(opts.headers.Authorization,"Bearer access-1");
   return response({success:false,message:"Authentication required."},401);
  }
  assert.equal(opts.headers.Authorization,calls<10?"Bearer access-1":"Bearer access-2");
  writes++;
  accepted.push(JSON.parse(opts.body).name);
  return response({success:true,provider:"drive",url:"https://drive.google.com/file/d/sample/view",type:"image"});
 });
 const token=await login();
 const files=Array.from({length:20},(_,i)=>({name:`photo-${i}.jpg`}));
 const result=await runTravelUploadBatch(files,{prepare:async f=>f,upload:file=>api("/drive/uploads/start",{method:"POST",token,body:{name:file.name}})});
 assert.equal(result.succeeded,20);assert.equal(result.failed.length,0);
 assert.equal(calls,21);assert.equal(writes,20);assert.equal(refreshes,1);
 assert.deepEqual(accepted,files.map(f=>f.name));
});

test("401 on parallel stale requests reuses the rotated token; FormData remains the same",async t=>{
 let refreshes=0,release;
 const form=new FormData();form.append("file",new Blob(["test"]),"photo.jpg");
 const attempts=[];
 mock(t,async(url,opts)=>{
  if(isLogin(url))return response(session(1));
  if(isRefresh(url)){refreshes++;await new Promise(r=>{release=r});return response(session(2))}
  attempts.push(opts.headers.Authorization);
  assert.equal(opts.body,form);
  return opts.headers.Authorization==="Bearer access-1"?response({message:"Invalid JWT"},401):response({success:true});
 });
 const token=await login();
 const a=api("/travel/preview",{token,method:"POST",form:true,body:form});
 const b=api("/travel/preview",{token,method:"POST",form:true,body:form});
 while(!release)await new Promise(r=>setImmediate(r));
 release();await Promise.all([a,b]);
 assert.equal(refreshes,1);assert.deepEqual(attempts,["Bearer access-1","Bearer access-1","Bearer access-2","Bearer access-2"]);
});

test("Google reconnect errors and forbidden owner permissions do not trigger refresh or retry",async t=>{
 let calls=0;
 mock(t,async(url)=>{
  if(isLogin(url))return response(session(1));
  assert.ok(!isRefresh(url));calls++;
  return calls===1?response({message:"Google access expired. Reconnect this account."},401)
   :calls===2?response({message:"Stored connection cannot be opened. Reconnect this account."},401)
   :response({message:"Owner permission required."},403);
 });
 const token=await login();
 await assert.rejects(api("/drive/uploads/start",{token}),/Google access expired. Reconnect this account/);
 await assert.rejects(api("/drive/uploads/start",{token}),/Stored connection cannot be opened/);
 await assert.rejects(api("/travel/admin",{token}),/does not have owner permission/);
 assert.equal(calls,3);
});

test("revoked refresh token fails closed without repeating upload calls",async t=>{
 let refreshes=0;
 mock(t,async url=>{
  if(isLogin(url))return response(session(1,1));
  if(isRefresh(url)){refreshes++;return response({error_code:"refresh_token_not_found"},400)}
  assert.fail("No owner mutation can run after refresh is rejected");
 });
 const token=await login();
 await assert.rejects(api("/travel/upload",{token,method:"POST"}),/sign in again/);
 await assert.rejects(api("/travel/upload",{token,method:"POST"}),/sign in again/);
 assert.equal(refreshes,1);
});

test("transient refresh failure is recoverable without discarding the session or replaying mutations",async t=>{
 let refreshes=0,writes=0;
 mock(t,async(url,opts)=>{
  if(isLogin(url))return response(session(1,1));
  if(isRefresh(url)){
   refreshes++;assert.deepEqual(JSON.parse(opts.body),{refresh_token:"refresh-1"});
   return refreshes===1?response({message:"Service unavailable"},503):response(session(2));
  }
  writes++;return response({success:true});
 });
 const token=await login();
 await assert.rejects(api("/travel/upload",{token,method:"POST"}),/Could not refresh/);
 assert.equal(writes,0);
 await api("/travel/upload",{token,method:"POST"});
 assert.equal(writes,1);
});

test("persistent owner 401 gets at most one retry and does not loop",async t=>{
 let refreshes=0,calls=0;
 mock(t,async url=>{
  if(isLogin(url))return response(session(1));
  if(isRefresh(url)){refreshes++;return response(session(2))}
  calls++;return response({message:"Authentication required."},401);
 });
 const token=await login();
 await assert.rejects(api("/travel/admin",{token}),/sign in again/);
 await assert.rejects(api("/travel/admin",{token}),/sign in again/);
 assert.equal(refreshes,1);assert.equal(calls,2);
});

test("logout during rotation revokes the newest access token and blocks pending and new requests",async t=>{
 let release,logoutHeader;
 mock(t,async(url,opts)=>{
  if(isLogin(url))return response(session(1,1));
  if(isRefresh(url)){await new Promise(r=>{release=r});return response(session(2))}
  if(url.endsWith("/auth/v1/logout")){logoutHeader=opts.headers.Authorization;return response({})}
  assert.fail("Closed owner session must not send requests");
 });
 const token=await login();
 const pending=api("/travel/admin",{token});
 const failed=assert.rejects(pending,/sign in again/);
 const logout=signOut(token);release();
 await Promise.all([failed,logout]);
 assert.equal(logoutHeader,"Bearer access-2");
 await assert.rejects(api("/travel/admin",{token}),/sign in again/);
});

test("public content remains accessible without creating or refreshing an admin session",async t=>{
 mock(t,async(url,opts)=>{
  assert.ok(url.endsWith("/portfolio/content"));assert.ok(opts.headers.Authorization.startsWith("Bearer "));
  assert.notEqual(opts.headers.Authorization,"Bearer access-1");return response({success:true});
 });
 assert.deepEqual(await api("/portfolio/content"),{success:true});
});
