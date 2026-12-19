import test from "node:test";
import assert from "node:assert/strict";
import {driveReference} from "../src/drive-media.mjs";
import {makeDriveService,seal,unseal} from "../src/supabase/functions/server/drive.mjs";
import {directDriveUpload,prepareDriveFile} from "../src/drive-client.mjs";

const SESSION="https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=safe-session";
const FILE="fakeDriveFile_123456789";
const OWNER="owner-a";
const KEY="test-only-secret-not-a-real-credential";
const SCOPE="https://www.googleapis.com/auth/drive.file";

function fixture(configured=true){
 const db=new Map(),calls=[],created={};
 const kv={get:async k=>structuredClone(db.get(k)),set:async(k,v)=>db.set(k,structuredClone(v)),del:async k=>db.delete(k),getByPrefix:async prefix=>[...db].filter(([k])=>k.startsWith(prefix)).map(([,v])=>structuredClone(v))};
 const consume=async k=>{const value=db.get(k);db.delete(k);return value};
 const env=name=>configured?({PORTFOLIO_GOOGLE_CLIENT_ID:"test-client",PORTFOLIO_GOOGLE_CLIENT_SECRET:"test-secret",PORTFOLIO_DRIVE_TOKEN_KEY:KEY}[name]):undefined;
 let corrupt=false,quota=100000000,clock=1000000000,aboutError=null;
 const fetcher=async(url,opts={})=>{
  calls.push({url,opts});
  const u=new URL(url),body=opts.body,j=v=>Response.json(v),identity=(opts.headers?.Authorization||"").endsWith("-two")?"two":"one";
  if(u.hostname==="oauth2.googleapis.com"&&u.pathname==="/token"){
   const code=body.get("code")||body.get("refresh_token");
   const id=code.endsWith("two")?"two":"one";
   return j({access_token:"access-"+id,refresh_token:"refresh-"+id,scope:SCOPE});
  }
  if(u.pathname==="/revoke")return j({});
  if(u.pathname.endsWith("/about")&&aboutError)return Response.json({error:{errors:[{reason:aboutError}],message:"test-private-error-details"}},{status:403});
  if(u.pathname.endsWith("/about"))return j({user:{permissionId:identity,emailAddress:identity+"@example.test",displayName:identity},storageQuota:{usage:"100",limit:String(quota)}});
  if(u.pathname==="/drive/v3/files"&&opts.method==="POST")return j({id:"folder-"+identity});
  if(u.pathname.endsWith("/generateIds"))return j({ids:[FILE]});
  if(url===SESSION&&opts.method==="PUT")return new Response(null,{status:308,headers:{Range:"bytes=0-49"}});
  if(u.pathname.startsWith("/upload/")){
   created.data=JSON.parse(body);created.size=Number(opts.headers["X-Upload-Content-Length"]);
   return new Response(null,{headers:{Location:SESSION}});
  }
  if(u.pathname.endsWith("/permissions"))return j({id:"anyone"});
  if(u.pathname.endsWith("/"+FILE))return j({id:FILE,size:corrupt?0:created.size,mimeType:created.data.mimeType,parents:created.data.parents,appProperties:created.data.appProperties,resourceKey:"0-abcdef"});
  throw Error("Unexpected mock URL");
 };
 const svc=makeDriveService({env,kv,consume,fetcher,now:()=>clock});
 async function connect(suffix="one",owner=OWNER){const start=await svc.start(owner),u=new URL(start.url);return svc.complete(owner,{state:u.searchParams.get("state"),code:"code-"+suffix})}
 return {svc,db,calls,created,connect,setAboutError:r=>aboutError=r,corrupt:()=>corrupt=true,smallQuota:()=>quota=100,advance:()=>clock+=11*60*1000};
}

test("Drive references are canonical and reject untrusted hosts and paths",()=>{
 assert.equal(driveReference("https://drive.google.com/open?id="+FILE+"&resourcekey=0-abc&usp=sharing").preview,"https://drive.google.com/file/d/"+FILE+"/preview?resourcekey=0-abc");
 for(const value of ["http://drive.google.com/file/d/"+FILE,"https://drive.google.com.attacker.test/file/d/"+FILE,"https://drive.google.com@evil.test/file/d/"+FILE,"https://drive.google.com/drive/folders/"+FILE,"https://drive.google.com/file/d/"+FILE+"/other","https://drive.google.com/file/d/"+FILE+"?resourcekey=%3Cscript%3E"])assert.equal(driveReference(value),null);
});
test("refresh token encryption binds ciphertext to its owner and account",async()=>{
 const sealed=await seal("refresh-test",KEY,"owner-a:account-a");
 assert.equal(await unseal(sealed,KEY,"owner-a:account-a"),"refresh-test");
 await assert.rejects(unseal(sealed,KEY,"owner-b:account-a"));
 await assert.rejects(unseal(sealed,"different-key","owner-a:account-a"));
});
test("unconfigured Drive remains disabled",async()=>{const {svc}=fixture(false);assert.deepEqual(await svc.list(OWNER),{configured:false,accounts:[]});await assert.rejects(svc.start(OWNER),/not configured/)});
test("OAuth state is owner-bound, expiring and single-use; only drive.file scope",async()=>{
 const f=fixture(),u=new URL((await f.svc.start(OWNER)).url),state=u.searchParams.get("state");
 assert.equal(u.searchParams.get("scope"),SCOPE);assert.equal(u.searchParams.get("code_challenge_method"),"S256");
 await assert.rejects(f.svc.complete("owner-b",{state,code:"code-one"}),/expired/);
 await f.svc.complete(OWNER,{state,code:"code-one"});
 await assert.rejects(f.svc.complete(OWNER,{state,code:"code-one"}),/expired/);
 const expired=new URL((await f.svc.start(OWNER)).url).searchParams.get("state");f.advance();
 await assert.rejects(f.svc.complete(OWNER,{state:expired,code:"code-one"}),/expired/);
});
test("two accounts have separate encrypted credentials and reconnect does not duplicate accounts",async()=>{
 const f=fixture(),first=await f.connect(),second=await f.connect("two");
 assert.notEqual(first.id,second.id);
 await f.connect();
 const result=await f.svc.list(OWNER);
 assert.equal(result.accounts.length,2);assert.equal((await f.svc.list("owner-b")).accounts.length,0);
 assert.ok(result.accounts.every(a=>a.quota.usage===100&&!a.refresh&&!a.folderId));
 assert.ok(!JSON.stringify([...f.db]).includes("refresh-one"));
 await f.svc.disconnect(OWNER,first.id);
 assert.equal((await f.svc.list(OWNER)).accounts.length,1);
 assert.ok(f.calls.some(c=>c.url.endsWith("/revoke")));
});
test("upload requires consent, adequate quota and verified matching file before sharing",async()=>{
 const f=fixture(),account=await f.connect("two");
 const input={accountId:account.id,albumId:"album-test",mime:"video/quicktime",size:100,name:"travel.MOV",publicConsent:true};
 await assert.rejects(f.svc.uploadStart(OWNER,{...input,publicConsent:false}),/permission/);
 await assert.rejects(f.svc.uploadStart("owner-b",input),/not connected/);
 const u=await f.svc.uploadStart(OWNER,input,"https://rautpradeep.com.np");
 assert.equal(f.calls.find(c=>c.url.includes("/upload/drive/")).opts.headers.Origin,"https://rautpradeep.com.np");
 assert.equal(u.sessionUri,SESSION);assert.deepEqual(f.created.data.parents,["folder-two"]);
 assert.equal(f.created.data.appProperties.portfolioUpload,u.uploadId);
 assert.ok(!JSON.stringify([...f.db]).includes(SESSION));
 assert.deepEqual(await f.svc.uploadStatus(OWNER,u),{complete:false,offset:50});
 await assert.rejects(f.svc.uploadFinish("owner-b",u),/expired/);
 const result=await f.svc.uploadFinish(OWNER,u);
 assert.equal(result.type,"video");assert.equal(result.driveAccountId,account.id);
 assert.equal(result.url,"https://drive.google.com/file/d/"+FILE+"/view?resourcekey=0-abcdef");
 const permissions=f.calls.filter(c=>c.url.endsWith("/permissions"));assert.equal(permissions.length,1);
 assert.deepEqual(JSON.parse(permissions[0].opts.body),{type:"anyone",role:"reader",allowFileDiscovery:false});
 assert.deepEqual(await f.svc.uploadFinish(OWNER,u),result);
 f.smallQuota();await assert.rejects(f.svc.uploadStart(OWNER,input),/free space/);
});
test("mismatched file remains private",async()=>{
 const f=fixture(),a=await f.connect();
 const u=await f.svc.uploadStart(OWNER,{accountId:a.id,albumId:"album-test",mime:"image/jpeg",size:100,name:"photo.jpg",publicConsent:true});
 f.corrupt();await assert.rejects(f.svc.uploadFinish(OWNER,u),/verification failed/);
 assert.equal(f.calls.filter(c=>c.url.endsWith("/permissions")).length,0);
});
test("direct browser uploader resumes missing Range and network interruption",async()=>{
 const size=9*1024*1024,file=new File([new Uint8Array(size)],"video.mp4",{type:"video/mp4"});
 const ranges=[],progress=[],calls=[];let status=0;
 const result=await directDriveUpload(file,{accountId:"account",albumId:"album",wait:async()=>{},onBytes:n=>progress.push(n),
 api:async(path,args)=>{calls.push(path);if(path.endsWith("/start"))return {uploadId:"upload",sessionUri:SESSION};
 if(path.endsWith("/status")){if(++status===1)throw Error("temporary network outage");return {offset:8*1024*1024,complete:false}}
 if(path.endsWith("/finish"))return {provider:"drive",url:"https://drive.google.com/file/d/"+FILE+"/view"};throw Error(path)},
 fetcher:async(url,opts)=>{assert.equal(url,SESSION);ranges.push(opts.headers["Content-Range"]);if(ranges.length===1)throw Error("connection lost");return new Response("{}",{status:200})}});
 assert.deepEqual(ranges,["bytes 0-8388607/"+size,"bytes 8388608-9437183/"+size]);assert.equal(progress.at(-1),size);assert.equal(result.provider,"drive");assert.ok(calls.includes("/drive/uploads/finish"));
});
test("direct uploader rejects untrusted session and unsupported inputs",async()=>{
 const file=new File(["video"],"clip.mov",{type:"video/quicktime"});assert.equal(await prepareDriveFile(file),file);
 await assert.rejects(prepareDriveFile(new File(["text"],"a.txt",{type:"text/plain"})),/Choose JPEG/);
 await assert.rejects(directDriveUpload(file,{api:async()=>({uploadId:"x",sessionUri:"https://evil.test/file"}),fetcher:async()=>{assert.fail("must not send media")}}),/invalid upload session/);
});

test("Drive API errors explain known setup problems without exposing raw Google error details",async()=>{
 const f=fixture();f.setAboutError("accessNotConfigured");await assert.rejects(f.connect(),err=>err.message.includes("Enable Google Drive API in the same Google Cloud project")&&!err.message.includes("test-private-error-details"));
 f.setAboutError("insufficientPermissions");await assert.rejects(f.connect(),/grant the Drive file permission/);
});
