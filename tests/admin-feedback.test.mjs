import test from "node:test";
import assert from "node:assert/strict";

test("CMS save feedback is immediate, private, recoverable, and restored", {timeout:5000}, async ()=>{
 const button=(action)=>({dataset:{action},disabled:false,textContent:"",setAttribute(){},closest(sel){return sel==="button"?this:null}});
 const save=button("save-draft"),publish=button("publish"),logout=button("logout");
 const status={dataset:{},hidden:true,textContent:""};
 const editor={innerHTML:""};
 const handlers={};
 const root={innerHTML:"",addEventListener(name,fn){handlers[name]=fn},querySelectorAll(sel){return sel.includes("save-draft")?[save,publish]:[]},querySelector(sel){return sel.includes("logout")?logout:null}};
 globalThis.document={getElementById(id){return ({admin:root,"admin-status":status,"login-status":status,editor})[id]||null}};
 globalThis.window={addEventListener(){}};
 globalThis.confirm=()=>true;
 const originalFetch=globalThis.fetch,OriginalFormData=globalThis.FormData;
 let complete,fail=false,draft=null,published=null;
 const calls=[];
 const finishSave=async()=>{while(!complete)await new Promise(r=>setImmediate(r));const resume=complete;complete=null;resume()};
 globalThis.FormData=class{get(k){return k==="email"?"mock@example.invalid":"MOCK-ONLY"}};
 const response=(data,http=200)=>({ok:http>=200&&http<300,status:http,json:async()=>data});
 globalThis.fetch=async (url,options)=>{
  if(url.includes("/auth/v1/token"))return response({access_token:"mock-session",refresh_token:"mock-refresh",expires_in:3600});
  if(url.includes("/portfolio/admin"))return response({success:true,draft,published});
  if(url.includes("/portfolio/draft")){
   calls.push("save");
   await new Promise(r=>{complete=r});
   if(fail)return response({success:false,message:"Mock failure"},500);
   draft=JSON.parse(options.body).content;
   return response({success:true});
  }
  if(url.includes("/portfolio/publish")){calls.push("publish");published=draft;return response({success:true})}
  throw Error("Unexpected network route");
 };
 try{
  await import("../src/admin.mjs");
  const form={id:"login-form",querySelector(sel){return sel==="button"?button("login"):{value:""}}};
  const login=()=>handlers.submit({target:form,preventDefault(){}});
  const click=b=>handlers.click({target:b});
  await login();
  assert.equal(save.textContent,"Save draft");
  let pending=click(save);
  assert.equal(save.textContent,"Saving…");assert.equal(save.disabled,true);assert.equal(publish.disabled,true);
  assert.equal(status.textContent,"Saving your private draft…");
  await click(save);assert.equal(calls.length,1);
  await finishSave();await pending;
  assert.equal(save.textContent,"Draft saved ✓");assert.equal(status.dataset.state,"success");assert.ok(draft);assert.equal(published,null);
  fail=true;pending=click(save);await finishSave();await pending;
  assert.match(status.textContent,/Save failed: Mock failure/);assert.equal(save.disabled,false);
  fail=false;pending=click(save);await finishSave();await pending;assert.equal(save.textContent,"Draft saved ✓");
  await login();assert.match(status.textContent,/saved draft has been restored/);assert.equal(save.textContent,"Draft saved ✓");
  globalThis.confirm=()=>false;await click(publish);assert.ok(!calls.includes("publish"));
  globalThis.confirm=()=>true;pending=click(publish);assert.equal(publish.textContent,"Publishing…");
  await finishSave();await pending;assert.equal(publish.textContent,"Published ✓");assert.equal(published,draft);
 }finally{
  globalThis.fetch=originalFetch;globalThis.FormData=OriginalFormData;
  delete globalThis.document;delete globalThis.window;delete globalThis.confirm;
 }
});
