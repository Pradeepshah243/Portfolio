const MB=1024*1024;
export const ALBUM_LIMIT=250;
const images=new Set(["image/jpeg","image/png","image/webp"]);
const videos=new Set(["video/mp4","video/webm"]);
function actualImageType(bytes){
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return "image/jpeg";
 if([137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b))return "image/png";
 if(String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP")return "image/webp";
 return "";
}
async function convertImage(file){
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();
  await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error("This photo format could not be opened. Export it as JPEG or PNG and try again."));image.src=url});
  if(!image.naturalWidth||!image.naturalHeight)throw Error("This photo has no readable dimensions.");
  const scale=Math.min(1,2400/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("Image conversion is unavailable on this device.");
  ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
  for(const quality of [.92,.8,.65]){
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",quality));
   if(blob&&blob.size<=10*MB)return new File([blob],file.name.replace(/\.[^.]+$/,"")+".jpg",{type:"image/jpeg"});
  }
  throw Error("This photo is still over 10 MB. Export a smaller JPEG and try again.");
 }finally{URL.revokeObjectURL(url)}
}
export async function prepareTravelFile(file,kind,{convert=convertImage}={}){
 if(!file||!file.size)throw Error("This file is empty.");
 const bytes=new Uint8Array(await file.slice(0,16).arrayBuffer());
 const actual=actualImageType(bytes);
 if(actual){
  const normalized=file.type===actual?file:new File([file],file.name,{type:actual});
  return normalized.size<=10*MB?normalized:convert(normalized);
 }
 if(file.type.startsWith("image/")||/\.(heic|heif|avif|gif|bmp|tiff?|jpe?g|png|webp)$/i.test(file.name))return convert(file);
 if(kind==="cover")throw Error("Choose a photo for the cover, not a video.");
 if(videos.has(file.type)){
  if(file.size>30*MB)throw Error("Video is larger than 30 MB. Export a smaller MP4 or WebM.");
  return file;
 }
 throw Error("Unsupported format. Use JPEG, PNG, WebP, MP4 or WebM; iPhone MOV videos need conversion to MP4.");
}
export async function runTravelUploadBatch(files,{kind="photo",existingCount=0,prepare=prepareTravelFile,upload,onProgress=()=>{},onSuccess=()=>{}}){
 const result={total:files.length,processed:0,succeeded:0,failed:[]};
 onProgress({...result});
 for(const file of files){
  try{
   if(kind==="photo"&&existingCount+result.succeeded>=ALBUM_LIMIT)throw Error("This album has reached its 250-media limit.");
   const prepared=await prepare(file,kind);
   const media=await upload(prepared);
   if(!media?.url||(!media?.storagePath&&media?.provider!=="drive")||!["image","video"].includes(media.type)||(kind==="cover"&&media.type!=="image"))throw Error("The server did not return valid media.");
   onSuccess(media);
   result.succeeded++;
  }catch(error){
   result.failed.push({name:file.name||"Unnamed file",reason:error instanceof Error?error.message:String(error)});
  }
  result.processed++;
  onProgress({...result,failed:[...result.failed]});
 }
 return result;
}
