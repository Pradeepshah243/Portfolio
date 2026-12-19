// Deploy over the existing make-server-b0d9ba53 Edge Function only after the setup checks.
// All writes and administrative reads require a verified Supabase user in the owner allowlist.
import { Hono } from "npm:hono@4";
import { cors } from "npm:hono@4/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import * as kv from "./kv_store.tsx";
import { normalizeContent, safeUrl } from "../../../content.mjs";
import { driveReference, driveBrowserKey } from "../../../drive-media.mjs";
import { registerDriveRoutes } from "./drive.mjs";

const app = new Hono<{ Variables: { ownerId: string } }>();
const prefix = "/make-server-b0d9ba53";
const sbUrl = Deno.env.get("SUPABASE_URL") || "";
const sbServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const sbAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
const ownerIds = new Set((Deno.env.get("PORTFOLIO_ADMIN_USER_IDS") || "").split(",").map(s=>s.trim()).filter(Boolean));
const origins = new Set(["https://www.rautpradeep.com.np", "https://rautpradeep.com.np", ...(Deno.env.get("PORTFOLIO_EXTRA_ORIGINS") || "").split(",").map(s=>s.trim()).filter(Boolean)]);
const travelBucket="make-b0d9ba53-travel";
const publicBucket="portfolio-public-assets";
const contentKeys={draft:"portfolio:v2:draft",published:"portfolio:v2:published"};
const supabase=createClient(sbUrl,sbServiceKey,{auth:{persistSession:false,autoRefreshToken:false}});
const authClient=createClient(sbUrl,sbAnonKey,{auth:{persistSession:false,autoRefreshToken:false}});
const problem=(c:any,status:number,message:string)=>c.json({success:false,message},status);
app.use("*",cors({origin:(origin)=>origins.has(origin)?origin:"",allowHeaders:["Content-Type","Authorization","apikey"],allowMethods:["GET","POST","PUT","DELETE","OPTIONS"],maxAge:600}));
app.use("*",async(c,next)=>{
  c.header("Cache-Control","no-store");
  c.header("X-Content-Type-Options","nosniff");
  const method=c.req.method;
  if(method==="OPTIONS")return next();
  const path=c.req.path;
  const isAdministrative=method!=="GET"||path===prefix+"/portfolio/admin"||path===prefix+"/travel/admin"||path.startsWith(prefix+"/drive/");
  if(!isAdministrative)return next();
  if(!ownerIds.size)return problem(c,503,"Owner access is not configured.");
  const header=c.req.header("Authorization")||"";
  const token=header.startsWith("Bearer ")?header.slice(7):"";
  if(!token)return problem(c,401,"Authentication required.");
  const result=await authClient.auth.getUser(token);
  if(result.error||!result.data.user)return problem(c,401,"Authentication required.");
  if(!ownerIds.has(result.data.user.id))return problem(c,403,"Owner permission required.");
  c.set("ownerId",result.data.user.id);
  return next();
});
app.onError((err,c)=>{console.error("Portfolio request failed:",err.name);return problem(c,500,"Request failed. Please try again.");});
function bounded(v:any,max=160){return typeof v==="string"?v.trim().slice(0,max):"";}
function validId(v:any){return typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);}
function validPath(v:any){return typeof v==="string"&&v.length<350&&/^[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/.test(v)&&!v.includes("..");}
async function readJSON(c:any,max:number){const len=Number(c.req.header("content-length")||0);if(len>max)throw new Error("Request too large");const raw=await c.req.text();if(raw.length>max)throw new Error("Request too large");return JSON.parse(raw);}
async function refreshUrl(path:any,current:any){
  if(validPath(path)){
    const {data,error}=await supabase.storage.from(travelBucket).createSignedUrl(path,3600);
    if(!error&&data?.signedUrl)return data.signedUrl;
  }
  return safeUrl(current);
}
function legacyPath(raw:any,id:string){try{const u=new URL(raw);if(u.origin!==sbUrl)return "";const mark="/storage/v1/object/sign/"+travelBucket+"/";if(!u.pathname.startsWith(mark))return "";const path=decodeURIComponent(u.pathname.slice(mark.length));return validPath(path)&&path.startsWith(id+"/")?path:""}catch{return ""}}
// Public album derivatives are immutable, small, and tied to the exact album/Drive file.
function previewPath(value:any,albumId:string,driveId:string,kind:"preview"|"thumb"){
  if(typeof value!=="string"||!validId(albumId)||!driveReference("https://drive.google.com/file/d/"+driveId+"/view"))return "";
  const prefix="travel-previews/"+albumId+"/"+driveId+"/";
  return value.startsWith(prefix)&&new RegExp("^[a-f0-9-]{36}-"+kind+"\\.(?:jpg|webp)$","i").test(value.slice(prefix.length))?value:"";
}
function previewFields(p:any,albumId:string,driveId:string,owner=false){
  const result:Record<string,string>={};
  for(const kind of ["preview","thumb"] as const){
    const path=previewPath(p[kind+"Path"],albumId,driveId,kind);
    if(path){result[kind]=supabase.storage.from(publicBucket).getPublicUrl(path).data.publicUrl;if(owner)result[kind+"Path"]=path}
  }
  return result;
}
async function cleanTrip(raw:any,owner=false){
  if(!raw||!validId(raw.id))return null;
  const id=raw.id,coverPath=validPath(raw.coverStoragePath)&&raw.coverStoragePath.startsWith(id+"/")?raw.coverStoragePath:legacyPath(raw.cover,id);
  const photos=await Promise.all((Array.isArray(raw.photos)?raw.photos:[]).filter((p:any)=>p&&typeof p==="object").slice(0,250).map(async(p:any)=>{
    const drive=p.provider==="drive"?driveReference(p.src):null;
    if(drive)return {src:drive.view,caption:bounded(p.caption,1000),type:p.type==="video"?"video":"image",provider:"drive",...previewFields(p,id,drive.id,owner),...(owner&&validId(p.driveAccountId)?{driveAccountId:p.driveAccountId}:{})};
    if(p.provider==="drive")return {src:"",caption:"",type:"image"};
    const path=validPath(p.storagePath)&&p.storagePath.startsWith(id+"/")?p.storagePath:legacyPath(p.src,id);
    const src=await refreshUrl(path,p.src||p.url);
    return {src,caption:bounded(p.caption,1000),type:p.type==="video"?"video":"image",...(owner&&path?{storagePath:path}:{})};
  }));
  return {id,title:bounded(raw.title,150)||"Travel album",location:bounded(raw.location,100),date:bounded(raw.date,100),cover:await refreshUrl(coverPath,raw.cover),photos:photos.filter(p=>p.src),...(owner&&coverPath?{coverStoragePath:coverPath}:{}),...(owner?{createdAt:bounded(raw.createdAt,80),updatedAt:bounded(raw.updatedAt,80)}:{})};
}
function tripInput(input:any,id:string,old:any={}){
  const title=bounded(input.title,150),location=bounded(input.location,100),date=bounded(input.date,100);
  if(!title||!location||!date||!validId(id))return null;
  const coverStoragePath=validPath(input.coverStoragePath)&&input.coverStoragePath.startsWith(id+"/")?input.coverStoragePath:"";
  const photos=(Array.isArray(input.photos)?input.photos:[]).filter((p:any)=>p&&typeof p==="object").slice(0,250).map((p:any)=>{
    const type=p.type==="video"?"video":"image",caption=bounded(p.caption,1000);
    if(p.provider==="drive"){const ref=driveReference(p.src);return ref?{src:ref.view,type,caption,provider:"drive",...Object.fromEntries((["preview","thumb"] as const).map(kind=>[kind+"Path",previewPath(p[kind+"Path"],id,ref.id,kind)]).filter(([,path])=>path)),...(validId(p.driveAccountId)?{driveAccountId:p.driveAccountId}:{})}:{src:"",storagePath:""}}
    return {src:safeUrl(p.src),type,caption,storagePath:validPath(p.storagePath)&&p.storagePath.startsWith(id+"/")?p.storagePath:""};
  }).filter((p:any)=>p.src||p.storagePath);
  return {id,title,location,date,cover:safeUrl(input.cover),coverStoragePath,photos,createdAt:old.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
}
async function getTrips(owner=false){
  const data=await kv.getByPrefix("travel:highlight:");
  const trips=(await Promise.all(data.slice(0,100).map(x=>cleanTrip(x,owner)))).filter(Boolean);
  return trips.sort((a:any,b:any)=>String(b.date).localeCompare(String(a.date)));
}
app.get(prefix+"/health",c=>c.json({status:"ok",version:2}));
app.get(prefix+"/portfolio/content",async c=>{const published=await kv.get(contentKeys.published);return c.json({success:true,content:published?normalizeContent(published):null});});
app.get(prefix+"/portfolio/admin",async c=>{const [draft,published]=await Promise.all([kv.get(contentKeys.draft),kv.get(contentKeys.published)]);return c.json({success:true,draft:draft?normalizeContent(draft):null,published:published?normalizeContent(published):null});});
app.put(prefix+"/portfolio/draft",async c=>{let body;try{body=await readJSON(c,500000)}catch{return problem(c,400,"Invalid or oversized content.")}if(!body?.content||typeof body.content!=="object"||Array.isArray(body.content))return problem(c,400,"Invalid portfolio content.");await kv.set(contentKeys.draft,normalizeContent(body.content));return c.json({success:true});});
app.post(prefix+"/portfolio/publish",async c=>{const draft=await kv.get(contentKeys.draft);if(!draft)return problem(c,400,"No draft to publish.");const previous=await kv.get(contentKeys.published);if(previous)await kv.set("portfolio:v2:previous",previous);await kv.set(contentKeys.published,normalizeContent(draft));return c.json({success:true});});
app.get(prefix+"/travel/highlights",async c=>c.json({success:true,highlights:await getTrips(false),driveBrowserKey:driveBrowserKey(Deno.env.get("PORTFOLIO_GOOGLE_BROWSER_KEY"))}));
app.get(prefix+"/travel/admin",async c=>c.json({success:true,highlights:await getTrips(true),driveBrowserKey:driveBrowserKey(Deno.env.get("PORTFOLIO_GOOGLE_BROWSER_KEY"))}));
app.get(prefix+"/travel/highlights/:id",async c=>{const id=c.req.param("id");if(!validId(id))return problem(c,400,"Invalid album.");const t=await cleanTrip(await kv.get("travel:highlight:"+id));return t?c.json({success:true,highlight:t}):problem(c,404,"Album not found.");});
app.post(prefix+"/travel/highlights",async c=>{let body;try{body=await readJSON(c,700000)}catch{return problem(c,400,"Invalid album data.")}const trip=tripInput(body,body.id);if(!trip)return problem(c,400,"Title, location, date and a valid identifier are required.");if(await kv.get("travel:highlight:"+trip.id))return problem(c,409,"Album already exists.");await kv.set("travel:highlight:"+trip.id,trip);return c.json({success:true});});
app.put(prefix+"/travel/highlights/:id",async c=>{const id=c.req.param("id");if(!validId(id))return problem(c,400,"Invalid album.");const old=await kv.get("travel:highlight:"+id);if(!old)return problem(c,404,"Album not found.");let body;try{body=await readJSON(c,700000)}catch{return problem(c,400,"Invalid album data.")}const trip=tripInput(body,id,old);if(!trip)return problem(c,400,"Invalid album data.");await kv.set("travel:highlight:"+id,trip);return c.json({success:true});});
app.delete(prefix+"/travel/highlights/:id",async c=>{const id=c.req.param("id");if(!validId(id))return problem(c,400,"Invalid album.");const old=await kv.get("travel:highlight:"+id);if(!old)return problem(c,404,"Album not found.");await kv.set("portfolio:v2:deleted-travel:"+id,old);await kv.del("travel:highlight:"+id);return c.json({success:true});});
const magic={
 "image/jpeg":{ext:"jpg",test:(b:Uint8Array)=>b[0]===255&&b[1]===216&&b[2]===255},
 "image/png":{ext:"png",test:(b:Uint8Array)=>b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10},
 "image/webp":{ext:"webp",test:(b:Uint8Array)=>String.fromCharCode(...b.slice(0,4))==="RIFF"&&String.fromCharCode(...b.slice(8,12))==="WEBP"},
 "video/mp4":{ext:"mp4",test:(b:Uint8Array)=>String.fromCharCode(...b.slice(4,8))==="ftyp"},
 "video/webm":{ext:"webm",test:(b:Uint8Array)=>b[0]===0x1a&&b[1]===0x45&&b[2]===0xdf&&b[3]===0xa3}
};
async function validateFile(file:any,imagesOnly:boolean){if(!(file instanceof File)||file.size===0)return null;const info=magic[file.type as keyof typeof magic];if(!info||(imagesOnly&&!file.type.startsWith("image/")))return null;const video=file.type.startsWith("video/");if(file.size>(video?30:10)*1024*1024)return null;const head=new Uint8Array(await file.slice(0,16).arrayBuffer());return info.test(head)?info:null;}
app.post(prefix+"/portfolio/upload",async c=>{if(Number(c.req.header("content-length")||0)>11*1024*1024)return problem(c,413,"Image too large.");const form=await c.req.formData();const file=form.get("file");const info=await validateFile(file,true);if(!info)return problem(c,400,"Choose JPEG, PNG or WebP under 10 MB.");const path="portfolio/"+crypto.randomUUID()+"."+info.ext;const {error}=await supabase.storage.from(publicBucket).upload(path,file as File,{contentType:(file as File).type,upsert:false});if(error)return problem(c,500,"Image upload failed. Check the storage configuration.");return c.json({success:true,url:supabase.storage.from(publicBucket).getPublicUrl(path).data.publicUrl});});
app.post(prefix+"/travel/upload",async c=>{if(Number(c.req.header("content-length")||0)>32*1024*1024)return problem(c,413,"Media too large.");const form=await c.req.formData();const file=form.get("file"),id=form.get("highlightId"),type=form.get("type");if(!validId(id)||!["cover","photo"].includes(String(type)))return problem(c,400,"Invalid upload.");const info=await validateFile(file,type==="cover");if(!info)return problem(c,400,"Unsupported media or file too large.");const path=id+"/"+crypto.randomUUID()+"."+info.ext;const {error}=await supabase.storage.from(travelBucket).upload(path,file as File,{contentType:(file as File).type,upsert:false});if(error)return problem(c,500,"Upload failed.");const url=await refreshUrl(path,"");if(!url)return problem(c,500,"Media URL unavailable.");return c.json({success:true,url,storagePath:path,type:(file as File).type.startsWith("video/")?"video":"image"});});
app.post(prefix+"/travel/preview",async c=>{
  if(Number(c.req.header("content-length")||0)>400*1024)return problem(c,413,"Preview too large.");
  const form=await c.req.formData(),id=form.get("highlightId"),source=form.get("driveUrl");
  const ref=driveReference(source);
  if(!validId(id)||!ref)return problem(c,400,"Invalid album or Drive file.");
  const preview=form.get("preview"),thumb=form.get("thumb");
  const valid=async(file:any,limit:number)=>{
    if(!(file instanceof File)||file.size>limit||!["image/jpeg","image/webp"].includes(file.type))return null;
    return await validateFile(file,true);
  };
  const previewInfo=await valid(preview,260*1024),thumbInfo=await valid(thumb,30*1024);
  if(!previewInfo||!thumbInfo)return problem(c,400,"Invalid optimized preview or thumbnail.");
  const base="travel-previews/"+id+"/"+ref.id+"/"+crypto.randomUUID();
  const previewPathValue=base+"-preview."+previewInfo.ext,thumbPathValue=base+"-thumb."+thumbInfo.ext;
  const upload=async(path:string,file:File)=>supabase.storage.from(publicBucket).upload(path,file,{contentType:file.type,cacheControl:"31536000",upsert:false});
  const result=await upload(previewPathValue,preview as File);
  if(result.error)return problem(c,500,"Preview storage failed.");
  const small=await upload(thumbPathValue,thumb as File);
  if(small.error){await supabase.storage.from(publicBucket).remove([previewPathValue]);return problem(c,500,"Thumbnail storage failed.");}
  return c.json({success:true,previewPath:previewPathValue,thumbPath:thumbPathValue,...previewFields({previewPath:previewPathValue,thumbPath:thumbPathValue},String(id),ref.id)});
});
registerDriveRoutes(app,prefix,{env:(name:string)=>Deno.env.get(name),kv,consume:async(key:string)=>{
  const {data,error}=await supabase.from("kv_store_b0d9ba53").delete().eq("key",key).select("value").maybeSingle();
  if(error)throw Error("Cannot consume authorization state");
  return data?.value;
}});
Deno.serve(app.fetch);
