// All routes registered here must run AFTER the existing verified owner middleware.
import {driveReference} from "../../../drive-media.mjs";
const DRIVE="https://www.googleapis.com/drive/v3", TOKEN="https://oauth2.googleapis.com/token";
const SCOPE="https://www.googleapis.com/auth/drive.file";
const MAX=2*1024*1024*1024;
const TYPES=new Set(["image/jpeg","image/png","image/webp","video/mp4","video/webm","video/quicktime"]);
const valid=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,150}$/.test(v);
const enc=new TextEncoder(),dec=new TextDecoder();
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
const from64=value=>Uint8Array.from(atob(value.replaceAll("-","+").replaceAll("_","/").padEnd(Math.ceil(value.length/4)*4,"=")),c=>c.charCodeAt(0));
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const digest=async value=>b64(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(value))));
function config(env){
 const clientId=env("PORTFOLIO_GOOGLE_CLIENT_ID")||"",secret=env("PORTFOLIO_GOOGLE_CLIENT_SECRET")||"",key=env("PORTFOLIO_DRIVE_TOKEN_KEY")||"";
 const redirectUri="https://www.rautpradeep.com.np/admin.html";
 return {clientId,secret,key,redirectUri,configured:!!(clientId&&secret&&key.length>=32)};
}
async function cryptKey(secret){return crypto.subtle.importKey("raw",await crypto.subtle.digest("SHA-256",enc.encode(secret)),"AES-GCM",false,["encrypt","decrypt"])}
export async function seal(value,key,context){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode(context)},await cryptKey(key),enc.encode(value));
 return {iv:b64(iv),cipher:b64(new Uint8Array(cipher))};
}
export async function unseal(value,key,context){
 const bytes=await crypto.subtle.decrypt({name:"AES-GCM",iv:from64(value.iv),additionalData:enc.encode(context)},await cryptKey(key),from64(value.cipher));
 return dec.decode(bytes);
}
const quota=q=>({usage:Number(q?.usage)||0,limit:q?.limit?Number(q.limit):null});
const safeAccount=a=>({id:a.id,email:a.email,name:a.name,connectedAt:a.connectedAt,quota:a.quota||null,needsReconnect:!!a.needsReconnect});
class DriveError extends Error{constructor(message,status=400){super(message);this.status=status}}
function checkedSession(value){
 try{const u=new URL(value);return u.protocol==="https:"&&u.hostname==="www.googleapis.com"&&!u.username&&!u.password&&!u.port&&u.pathname==="/upload/drive/v3/files"&&!!u.searchParams.get("upload_id")}catch{return false}
}
export function makeDriveService({env,kv,consume,fetcher=fetch,now=()=>Date.now()}){
 const settings=()=>config(env);
 const requireConfig=()=>{const c=settings();if(!c.configured)throw new DriveError("Google Drive setup is not configured yet.",503);return c};
 const keyFor=(owner,id)=>"portfolio:drive:account:"+owner+":"+id;
 const sessionKey=(owner,id)=>"portfolio:drive:upload:"+owner+":"+id;
 async function request(url,access,options={}){
  const response=await fetcher(url,{...options,headers:{...(access?{Authorization:"Bearer "+access}:{}),...(options.headers||{})},redirect:"error"});
  return response;
 }
 async function jsonResult(response,message){
  if(!response.ok){
   // Return specific, safe guidance instead of exposing Google's raw response (which may contain credentials or identifiers).
   const data=await response.json().catch(()=>({}));
   const reasons=[...(Array.isArray(data.error?.errors)?data.error.errors:[]),...(Array.isArray(data.error?.details)?data.error.details:[])].map(x=>x?.reason);
   const suffix=reasons.some(x=>["accessNotConfigured","SERVICE_DISABLED","API_DISABLED"].includes(x))?" Enable Google Drive API in the same Google Cloud project as the OAuth client."
    :reasons.some(x=>["insufficientPermissions","ACCESS_TOKEN_SCOPE_INSUFFICIENT"].includes(x))?" Reconnect and grant the Drive file permission."
    :reasons.some(x=>["domainPolicy","ORG_RESTRICTION"].includes(x))?" The Google account or organization blocks Drive API access."
    :reasons.some(x=>["storageQuotaExceeded","quotaExceeded","rateLimitExceeded","userRateLimitExceeded"].includes(x))?" Google reported a storage or API quota limit."
    :"";
   throw new DriveError(message+" (Google HTTP "+response.status+")."+suffix,response.status===429?429:502);
  }
  return response.json();
 }
 async function tokenRequest(params){
  const c=requireConfig();
  const response=await request(TOKEN,null,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:c.clientId,client_secret:c.secret,...params})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok||!data.access_token)throw new DriveError(data.error==="invalid_grant"?"Google access expired. Reconnect this account.":"Google authorization could not be completed.",data.error==="invalid_grant"?401:502);
  return data;
 }
 async function accessToken(owner,a){
  const c=requireConfig();
  let refresh;
  try{refresh=await unseal(a.refresh,c.key,keyFor(owner,a.id))}catch{throw new DriveError("Stored connection cannot be opened. Reconnect this account.",401)}
  return (await tokenRequest({grant_type:"refresh_token",refresh_token:refresh})).access_token;
 }
 const getAccount=async(owner,id)=>{if(!valid(id))throw new DriveError("Invalid account.");const a=await kv.get(keyFor(owner,id));if(!a)throw new DriveError("Google account not connected.",404);return a};
 async function about(token){
  return jsonResult(await request(DRIVE+"/about?fields=user(permissionId,emailAddress,displayName),storageQuota(limit,usage)",token),"Cannot read Drive account information.");
 }
 async function list(owner){
  const c=settings();
  if(!c.configured)return {configured:false,accounts:[]};
  const list=(await kv.getByPrefix("portfolio:drive:account:"+owner+":")).slice(0,20);
  const accounts=await Promise.all(list.map(async a=>{try{return safeAccount({...a,quota:quota((await about(await accessToken(owner,a))).storageQuota),needsReconnect:false})}catch{return safeAccount({...a,needsReconnect:true})}}));
  return {configured:true,accounts};
 }
 async function start(owner){
  const c=requireConfig(),state=random(),verifier=random();
  await kv.set("portfolio:drive:oauth:"+state,{owner,verifier,expiresAt:now()+10*60*1000});
  const params=new URLSearchParams({client_id:c.clientId,redirect_uri:c.redirectUri,response_type:"code",scope:SCOPE,access_type:"offline",prompt:"consent select_account",state,code_challenge:await digest(verifier),code_challenge_method:"S256"});
  return {url:"https://accounts.google.com/o/oauth2/v2/auth?"+params};
 }
 async function complete(owner,{state,code}){
  const c=requireConfig();
  if(!valid(state)||typeof code!=="string"||!code||code.length>4096)throw new DriveError("Invalid Google return.");
  const stateKey="portfolio:drive:oauth:"+state,record=await kv.get(stateKey);
  if(!record||record.owner!==owner||record.expiresAt<now())throw new DriveError("Google connection expired. Start again.");
  const used=await consume(stateKey);if(!used||used.owner!==owner||used.expiresAt<now())throw new DriveError("This Google connection has already been used.");
  const tokens=await tokenRequest({grant_type:"authorization_code",code,redirect_uri:c.redirectUri,code_verifier:used.verifier});
  if(tokens.scope&&!tokens.scope.split(" ").includes(SCOPE))throw new DriveError("Google Drive file permission was not granted.");
  const info=await about(tokens.access_token);
  if(!info.user?.permissionId||!info.user?.emailAddress)throw new DriveError("Google account could not be identified.");
  const id=await digest(info.user.permissionId),storeKey=keyFor(owner,id),old=await kv.get(storeKey);
  if(!old&&(await kv.getByPrefix("portfolio:drive:account:"+owner+":")).length>=20)throw new DriveError("Up to 20 accounts can be connected.");
  const refresh=tokens.refresh_token?await seal(tokens.refresh_token,c.key,storeKey):old?.refresh;
  if(!refresh)throw new DriveError("Google did not grant lasting access. Reconnect and approve consent.");
  const account={id,email:info.user.emailAddress,name:info.user.displayName||info.user.emailAddress,connectedAt:old?.connectedAt||new Date(now()).toISOString(),refresh,folderId:old?.folderId||"",quota:quota(info.storageQuota)};
  await kv.set(storeKey,account);return safeAccount(account);
 }
 async function disconnect(owner,id){
  const a=await getAccount(owner,id),c=requireConfig();
  const refresh=await unseal(a.refresh,c.key,keyFor(owner,id)).catch(()=>null);
  // Revoke this application's authority; never delete uploaded files or their public sharing.
  if(refresh){const r=await request("https://oauth2.googleapis.com/revoke",null,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({token:refresh})});if(!r.ok&&r.status!==400)throw new DriveError("Google revocation failed. Please retry.",502)}
  await kv.del(keyFor(owner,id));return {success:true};
 }
 async function folder(owner,a,access){
  if(valid(a.folderId))return a.folderId;
  const r=await jsonResult(await request(DRIVE+"/files?fields=id",access,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:"Pradeep Portfolio Media",mimeType:"application/vnd.google-apps.folder"})}),"Cannot create the private portfolio folder.");
  if(!valid(r.id))throw new DriveError("Folder could not be created.",502);
  a.folderId=r.id;await kv.set(keyFor(owner,a.id),a);return r.id;
 }
 async function uploadStart(owner,input,requestOrigin){
  const c=requireConfig(),{accountId,albumId,mime,size}=input;
  const uploadOrigin=["https://www.rautpradeep.com.np","https://rautpradeep.com.np"].includes(requestOrigin)?requestOrigin:"https://www.rautpradeep.com.np";
  if(input.publicConsent!==true||!valid(albumId)||!TYPES.has(mime)||!Number.isSafeInteger(size)||size<=0||size>MAX)throw new DriveError("Invalid upload or missing permission to share this file publicly.");
  const a=await getAccount(owner,accountId),access=await accessToken(owner,a);
  const info=await about(access),q=quota(info.storageQuota);
  if(q.limit!==null&&q.usage+size>q.limit)throw new DriveError("Not enough free space in this Google account.",409);
  const parent=await folder(owner,a,access),uploadId=random();
  const generated=await jsonResult(await request(DRIVE+"/files/generateIds?count=1&space=drive&type=files",access),"Google could not reserve a file ID.");
  const fileId=generated.ids?.[0];if(!valid(fileId))throw new DriveError("Invalid Google file ID.",502);
  const name=typeof input.name==="string"?input.name.trim().slice(0,200):"";
  if(!name)throw new DriveError("File name is required.");
  const response=await request("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id",access,{method:"POST",headers:{"Content-Type":"application/json; charset=UTF-8","X-Upload-Content-Type":mime,"X-Upload-Content-Length":String(size),"Origin":uploadOrigin},body:JSON.stringify({id:fileId,name,mimeType:mime,parents:[parent],appProperties:{portfolioUpload:uploadId,album:albumId}})});
  const sessionUri=response.headers.get("Location");
  if(!response.ok||!checkedSession(sessionUri))throw new DriveError("Google could not start the upload.",502);
  const k=sessionKey(owner,uploadId);
  await kv.set(k,{accountId,albumId,fileId,folderId:parent,mime,size,expiresAt:now()+7*24*60*60*1000,session:await seal(sessionUri,c.key,k)});
  return {uploadId,sessionUri};
 }
 async function getUpload(owner,id){
  if(!valid(id))throw new DriveError("Invalid upload.");
  const k=sessionKey(owner,id),s=await kv.get(k);
  if(!s||s.expiresAt<now())throw new DriveError("Upload session expired. Start the file again.",404);
  return {...s,k};
 }
 async function uploadStatus(owner,{uploadId}){
  const c=requireConfig(),s=await getUpload(owner,uploadId);
  if(s.finished)return {complete:true,offset:s.size};
  const uri=await unseal(s.session,c.key,s.k);if(!checkedSession(uri))throw new DriveError("Invalid upload session.");
  // A resumable session URI is a capability; never log or expose it to other callers.
  const r=await fetcher(uri,{method:"PUT",headers:{"Content-Range":"bytes */"+s.size,"Content-Length":"0"},body:"",redirect:"manual"});
  if(r.ok)return {complete:true,offset:s.size};
  if(r.status===308){const match=/^bytes=0-(\d+)$/.exec(r.headers.get("Range")||"");return {complete:false,offset:match?Number(match[1])+1:0}}
  throw new DriveError("Google upload status unavailable. Retry this file.",502);
 }
 async function uploadFinish(owner,{uploadId}){
  const s=await getUpload(owner,uploadId);
  if(s.finished)return s.finished;
  const a=await getAccount(owner,s.accountId),access=await accessToken(owner,a);
  const metadata=await jsonResult(await request(DRIVE+"/files/"+encodeURIComponent(s.fileId)+"?fields=id,size,mimeType,parents,appProperties,resourceKey,trashed",access),"File is not fully uploaded yet.");
  if(metadata.id!==s.fileId||metadata.trashed||Number(metadata.size)!==s.size||metadata.mimeType!==s.mime||metadata.appProperties?.portfolioUpload!==uploadId||metadata.appProperties?.album!==s.albumId||!metadata.parents?.includes(s.folderId))throw new DriveError("Uploaded file verification failed.",409);
  // Only this exact app-created file gets public viewer access.
  await jsonResult(await request(DRIVE+"/files/"+encodeURIComponent(s.fileId)+"/permissions",access,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({type:"anyone",role:"reader",allowFileDiscovery:false})}),"File uploaded privately, but Google sharing permission failed.");
  const ref=driveReference("https://drive.google.com/file/d/"+s.fileId+"/view"+(metadata.resourceKey?"?resourcekey="+encodeURIComponent(metadata.resourceKey):""));
  if(!ref)throw new DriveError("Invalid Drive media reference.",502);
  const result={provider:"drive",url:ref.view,storagePath:"",type:s.mime.startsWith("video/")?"video":"image",driveAccountId:s.accountId};
  const {k,...stored}=s;await kv.set(k,{...stored,session:null,finished:result});
  return result;
 }
 return {list,start,complete,disconnect,uploadStart,uploadStatus,uploadFinish};
}
export function registerDriveRoutes(app,prefix,deps){
 const svc=makeDriveService(deps);
 const route=(method,path,handler)=>app[method](prefix+"/drive"+path,async c=>{
  const owner=c.get("ownerId");if(!owner)return c.json({success:false,message:"Owner access required."},403);
  try{
   let body={};
   if(method==="post"){const raw=await c.req.text();if(raw.length>16000)throw new DriveError("Request too large.",413);try{body=JSON.parse(raw||"{}")}catch{throw new DriveError("Invalid JSON request.")}if(!body||typeof body!=="object"||Array.isArray(body))throw new DriveError("Invalid request body.")}
   const result=await handler(owner,body,c);
   return c.json({success:true,...result});
  }catch(error){const e=error instanceof DriveError?error:new DriveError("Google Drive request failed. Please retry.",500);return c.json({success:false,message:e.message},e.status)}
 });
 route("get","/accounts",owner=>svc.list(owner));
 route("post","/connect/start",owner=>svc.start(owner));
 route("post","/connect/complete",async(owner,body)=>({account:await svc.complete(owner,body)}));
 route("delete","/accounts/:id",(owner,_body,c)=>svc.disconnect(owner,c.req.param("id")));
 route("post","/uploads/start",(owner,body,c)=>svc.uploadStart(owner,body,c.req.header("Origin")));
 route("post","/uploads/status",(owner,body)=>svc.uploadStatus(owner,body));
 route("post","/uploads/finish",(owner,body)=>svc.uploadFinish(owner,body));
}
