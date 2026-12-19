// Development-only, loopback-bound mock database and media store. No Supabase access.
import {mkdir,readFile,writeFile,rename} from "node:fs/promises";
import {resolve} from "node:path";
import {randomUUID} from "node:crypto";
import {defaults,normalizeContent} from "../src/content.mjs";
const store=resolve(".portfolio-demo"),statePath=resolve(store,"state.json"),mediaDir=resolve(store,"media");
const mime={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","video/mp4":"mp4","video/webm":"webm"};
const reverse=Object.fromEntries(Object.entries(mime).map(([type,ext])=>[ext,type]));
const seedRevision=2;
const newProjectIds=new Set(["mmf-2083-website","mmf-management","personalvault","ceiling-calculator","ai-video-studio"]);
const demoRecord=()=>({seedRevision,draft:null,published:normalizeContent(defaults),trips:[]});
function migrateDemo(db){
  if((db.seedRevision||0)>=seedRevision)return false;
  for(const snapshot of [db.published,db.draft]){
    if(!snapshot||!Array.isArray(snapshot.projects))continue;
    const existing=new Set(snapshot.projects.map(p=>p?.id));
    const missing=defaults.projects.filter(p=>newProjectIds.has(p.id)&&!existing.has(p.id));
    snapshot.projects=[...structuredClone(missing),...snapshot.projects];
  }
  db.seedRevision=seedRevision;
  return true;
}
let state;
let saves=Promise.resolve();
async function load(){if(state)return state;try{state=JSON.parse(await readFile(statePath,"utf8"));}catch(e){if(e.code!=="ENOENT")throw e;state=demoRecord()}if(migrateDemo(state))await save();return state;}
async function save(){const snapshot=JSON.stringify(state,null,2);saves=saves.catch(()=>{}).then(async()=>{await mkdir(store,{recursive:true});await writeFile(statePath+".tmp",snapshot);await rename(statePath+".tmp",statePath)});await saves;}
function reply(res,code,data){res.writeHead(code,{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"});res.end(JSON.stringify(data));}
async function body(req,max){let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>max)throw Error("File or request is too large.");chunks.push(chunk)}return Buffer.concat(chunks);}
const str=(v,n=160)=>typeof v==="string"?v.trim().slice(0,n):"";
const validId=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
const localMedia=v=>typeof v==="string"&&/^\/images\/demo\/[a-f0-9-]+\.(jpg|png|webp|mp4|webm)$/.test(v)?v:"";
function cleanTrip(v,id){
  return {id,title:str(v.title),location:str(v.location),date:str(v.date),cover:localMedia(v.cover),coverStoragePath:localMedia(v.coverStoragePath),photos:(Array.isArray(v.photos)?v.photos:[]).slice(0,100).map(p=>({src:localMedia(p?.src),storagePath:localMedia(p?.storagePath),type:p?.type==="video"?"video":"image",caption:str(p?.caption,1000)})).filter(p=>p.src)};
}
function magicMatches(type,b){
  if(type==="image/jpeg")return b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255;
  if(type==="image/png")return b.length>=8&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if(type==="image/webp")return b.length>=12&&b.subarray(0,4).toString()==="RIFF"&&b.subarray(8,12).toString()==="WEBP";
  if(type==="video/mp4")return b.length>=12&&b.subarray(4,8).toString()==="ftyp";
  if(type==="video/webm")return b.length>=4&&b.subarray(0,4).equals(Buffer.from([26,69,223,163]));
  return false;
}
export async function handleDemo(req,res,path,port){
  const hosts=new Set(["127.0.0.1:"+port,"localhost:"+port]);
  if(!hosts.has(req.headers.host)||req.headers.origin&&!hosts.has(req.headers.origin.replace(/^http:\/\//,""))){reply(res,403,{success:false,message:"Local demo access only."});return true;}
  if(path.startsWith("/images/demo/")){
    if(!localMedia(path)||req.method!=="GET"&&req.method!=="HEAD"){reply(res,404,{success:false});return true;}
    try{const name=path.split("/").pop(),data=await readFile(resolve(mediaDir,name));res.writeHead(200,{"content-type":reverse[name.split(".").pop()],"cache-control":"no-store","x-content-type-options":"nosniff","content-length":data.length});res.end(req.method==="HEAD"?undefined:data)}catch{res.writeHead(404);res.end()}return true;
  }
  if(!path.startsWith("/__demo/"))return false;
  if(req.headers["x-portfolio-demo"]!=="1"){reply(res,403,{success:false,message:"Open the local demo interface."});return true;}
  const route=path.slice("/__demo".length),method=req.method;
  try{
    const db=await load();
    if(method==="GET"&&route==="/portfolio/content")return reply(res,200,{success:true,content:db.published}),true;
    if(method==="GET"&&route==="/portfolio/admin")return reply(res,200,{success:true,draft:db.draft,published:db.published}),true;
    if(method==="GET"&&(route==="/travel/admin"||route==="/travel/highlights"))return reply(res,200,{success:true,highlights:db.trips}),true;
    if(method==="PUT"&&route==="/portfolio/draft"){
      const input=JSON.parse((await body(req,500000)).toString());db.draft=normalizeContent(input.content);await save();return reply(res,200,{success:true}),true;
    }
    if(method==="POST"&&route==="/portfolio/publish"){if(!db.draft)throw Error("Save a draft first.");db.published=structuredClone(db.draft);await save();return reply(res,200,{success:true}),true;}
    if(method==="POST"&&(route==="/portfolio/upload"||route==="/travel/upload")){
      const type=req.headers["content-type"],ext=mime[type];
      if(!ext||((route==="/portfolio/upload"||req.headers["x-demo-upload-kind"]==="cover")&&!type.startsWith("image/")))throw Error("Choose a supported image or video.");
      const data=await body(req,(type.startsWith("video/")?30:10)*1024*1024);
      if(!magicMatches(type,data))throw Error("Invalid media file.");
      const name=randomUUID()+"."+ext;await mkdir(mediaDir,{recursive:true});await writeFile(resolve(mediaDir,name),data);
      const url="/images/demo/"+name;return reply(res,200,{success:true,url,storagePath:url,type:type.startsWith("video/")?"video":"image"}),true;
    }
    if(method==="POST"&&route==="/travel/highlights"){
      const input=JSON.parse((await body(req,700000)).toString());if(!validId(input.id)||db.trips.some(t=>t.id===input.id))throw Error("Invalid or duplicate album.");const t=cleanTrip(input,input.id);if(!t.title||!t.location||!t.date)throw Error("Complete all album fields.");db.trips.push(t);await save();return reply(res,200,{success:true}),true;
    }
    if(route.startsWith("/travel/highlights/")&&["PUT","DELETE"].includes(method)){
      const id=route.slice("/travel/highlights/".length);if(!validId(id))throw Error("Invalid album.");const index=db.trips.findIndex(t=>t.id===id);if(index<0)throw Error("Album not found.");if(method==="DELETE"){db.trips.splice(index,1);}else{const input=JSON.parse((await body(req,700000)).toString()),t=cleanTrip(input,id);if(!t.title||!t.location||!t.date)throw Error("Complete all album fields.");db.trips[index]=t;}await save();return reply(res,200,{success:true}),true;
    }
    reply(res,404,{success:false,message:"Demo endpoint not found."});return true;
  }catch(e){reply(res,400,{success:false,message:e.message||"Local demo request failed."});return true;}
}
