import {driveReference} from "./drive-media.mjs";
import {prepareTravelFile} from "./travel-upload.mjs";
const CHUNK=8*1024*1024, MAX_SIZE=2*1024*1024*1024;
const driveSession=(url)=>{try{const u=new URL(url);return u.protocol==="https:"&&u.hostname==="www.googleapis.com"&&!u.username&&!u.password&&!u.port&&u.pathname==="/upload/drive/v3/files"&&!!u.searchParams.get("upload_id")}catch{return false}};
const accepted=new Set(["image/jpeg","image/png","image/webp","video/mp4","video/webm","video/quicktime"]);
export async function prepareDriveFile(file){
 if(!file?.size)throw Error("File is empty.");
 if(file.size>MAX_SIZE)throw Error("This uploader supports files up to 2 GB each.");
 // Keep large supported videos, including iPhone MOV, in their original format.
 if(accepted.has(file.type))return file;
 if(/\.mov$/i.test(file.name)&&!file.type)return new File([file],file.name,{type:"video/quicktime"});
 if(file.type.startsWith("image/")||/\.(heic|heif|avif|jpe?g|png|webp)$/i.test(file.name))return prepareTravelFile(file,"photo");
 throw Error("Choose JPEG, PNG, WebP, MP4, WebM or MOV.");
}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
export async function directDriveUpload(file,{accountId,albumId,api,fetcher=fetch,onBytes=()=>{},wait=pause}){
 const init=await api("/drive/uploads/start",{method:"POST",body:{accountId,albumId,name:file.name,mime:file.type,size:file.size,publicConsent:true}});
 if(!driveSession(init.sessionUri)||typeof init.uploadId!=="string")throw Error("Google returned an invalid upload session.");
 const status=async()=>{
  for(let i=0;i<4;i++){
   try{return await api("/drive/uploads/status",{method:"POST",body:{uploadId:init.uploadId}})}
   catch(error){if(i===3)throw error;await wait(500*2**i)}
  }
 };
 let offset=0,failed=0,complete=false;
 while(offset<file.size&&!complete){
  const end=Math.min(offset+CHUNK,file.size),previous=offset;
  let response;
  try{
   response=await fetcher(init.sessionUri,{method:"PUT",headers:{"Content-Type":file.type,"Content-Range":`bytes ${offset}-${end-1}/${file.size}`},body:file.slice(offset,end),redirect:"follow"});
  }catch{
   if(++failed>4)throw Error("Upload interrupted. Check your connection, then try this file again.");
   await wait(500*2**failed);
   const recovered=await status();
   complete=recovered.complete===true;offset=complete?file.size:Number(recovered.offset);
   if(!Number.isSafeInteger(offset)||offset<0||offset>file.size)throw Error("Invalid upload progress response.");
   if(offset>previous)failed=0;onBytes(offset,file.size);continue;
  }
  if(response.ok){complete=true;offset=file.size}
  else if(response.status===308){
   // Some mobile browsers do not expose Google's Range header to JavaScript.
   const range=/^bytes=0-(\d+)$/.exec(response.headers.get("Range")||"");
   if(range)offset=Number(range[1])+1;
   else{const recovered=await status();complete=recovered.complete===true;offset=complete?file.size:Number(recovered.offset)}
  }else if(response.status===429||response.status>=500){
   if(++failed>4)throw Error("Google Drive is temporarily unavailable. Try this file again later.");
   await wait(500*2**failed);
   const recovered=await status();complete=recovered.complete===true;offset=complete?file.size:Number(recovered.offset);
  }else throw Error("Google Drive rejected this upload (HTTP "+response.status+"). Check its quota or reconnect the account.");
  if(!Number.isSafeInteger(offset)||offset<0||offset>file.size)throw Error("Invalid upload progress response.");
  if(offset>previous)failed=0;else if(!complete&&++failed>4)throw Error("Upload could not make progress.");
  onBytes(offset,file.size);
 }
 // Verify the exact created file before its public sharing permission is enabled.
 const result=await api("/drive/uploads/finish",{method:"POST",body:{uploadId:init.uploadId}});
 if(result.provider!=="drive"||!driveReference(result.url))throw Error("Drive upload verification failed.");
 return result;
}
