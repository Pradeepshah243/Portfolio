import test from "node:test";
import assert from "node:assert/strict";
import {prepareTravelFile,runTravelUploadBatch,ALBUM_LIMIT} from "../src/travel-upload.mjs";
const jpeg=(name,type="image/jpeg")=>new File([Uint8Array.of(255,216,255,0,1)],name,{type});
test("24-file batch continues after sixth file fails and reports 23 uploaded",async()=>{
 const files=Array.from({length:24},(_,i)=>jpeg("photo-"+(i+1)+".jpg"));
 const events=[],saved=[];
 const result=await runTravelUploadBatch(files,{upload:async f=>{
  if(f.name==="photo-6.jpg")throw Error("Unsupported media or file too large.");
  return {url:"https://example.invalid/"+f.name,storagePath:"trip/"+f.name,type:"image"};
 },onSuccess:m=>saved.push(m),onProgress:p=>events.push(p.processed)});
 assert.equal(result.succeeded,23);assert.equal(result.failed.length,1);
 assert.equal(result.failed[0].name,"photo-6.jpg");assert.equal(saved.length,23);
 assert.deepEqual(events,Array.from({length:25},(_,i)=>i));
});
test("relabels JPEG bytes and attempts conversion for unsupported photos",async()=>{
 const file=jpeg("photo.heic","image/heic");
 assert.equal((await prepareTravelFile(file,"photo")).type,"image/jpeg");
 const converted=jpeg("photo.jpg");
 const heic=new File([Uint8Array.of(0,0,0,24,102,116,121,112)],"photo.heic",{type:"image/heic"});
 assert.equal(await prepareTravelFile(heic,"photo",{convert:async()=>converted}),converted);
 await assert.rejects(prepareTravelFile(new File(["abc"],"clip.mov",{type:"video/quicktime"}),"photo"),/conversion to MP4/);
});
test("per-album limit, invalid server responses and all-failed reporting",async()=>{
 const result=await runTravelUploadBatch([jpeg("one.jpg"),jpeg("two.jpg"),jpeg("three.jpg")],{existingCount:ALBUM_LIMIT-1,upload:async f=>({url:"https://example.invalid/"+f.name,storagePath:"trip/"+f.name,type:"image"})});
 assert.equal(result.succeeded,1);assert.equal(result.failed.length,2);
 const failures=await runTravelUploadBatch([jpeg("one.jpg"),jpeg("two.jpg")],{upload:async()=>({success:true})});
 assert.equal(failures.succeeded,0);assert.equal(failures.failed.length,2);
});
