// Create small, immutable public web-gallery derivatives without changing the Drive original.
import { driveMediaRequest, driveReference } from "./drive-media.mjs";
export const PREVIEW_BYTES=260*1024;
export const THUMB_BYTES=30*1024;
export function scaledDimensions(width,height,maxSide){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1||!Number.isFinite(maxSide)||maxSide<1)throw Error("Media has no readable dimensions.");
 const scale=Math.min(1,maxSide/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
function openImage(src,remote){
 return new Promise((resolve,reject)=>{
  const image=new Image();if(remote)image.crossOrigin="anonymous";image.referrerPolicy="strict-origin-when-cross-origin";
  const done=(error)=>{clearTimeout(timer);image.onload=null;image.onerror=null;if(error){image.removeAttribute("src");reject(error)}else resolve(image)};
  const timer=setTimeout(()=>done(Error("Photo download timed out.")),45000);
  image.onload=()=>done();image.onerror=()=>done(Error("Unable to read the source photo."));image.src=src;
 });
}
async function openVideoFrame(src,remote){
 const video=document.createElement("video");if(remote)video.crossOrigin="anonymous";
 video.muted=true;video.playsInline=true;video.preload="auto";
 try{
  await new Promise((resolve,reject)=>{
   const finish=(error)=>{clearTimeout(timer);video.removeEventListener("loadeddata",loaded);video.removeEventListener("error",failed);if(error)reject(error);else resolve()};
   const loaded=()=>finish(),failed=()=>finish(Error("Unable to read a video frame."));
   const timer=setTimeout(()=>finish(Error("Video preview timed out.")),30000);
   video.addEventListener("loadeddata",loaded);video.addEventListener("error",failed);video.src=src;video.load();
  });
  return video;
 }catch(error){video.removeAttribute("src");video.load();throw error}
}
async function encode(source,width,height,maxSide,byteLimit){
 const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{alpha:false});
 if(!ctx)throw Error("Image compression is unavailable.");
 try{
  for(const side of [maxSide,Math.round(maxSide*.8),Math.round(maxSide*.64),Math.round(maxSide*.5)]){
   const dim=scaledDimensions(width,height,side);canvas.width=dim.width;canvas.height=dim.height;
   ctx.fillStyle="#fff";ctx.fillRect(0,0,dim.width,dim.height);ctx.drawImage(source,0,0,dim.width,dim.height);
   for(const quality of [.84,.73,.61,.49]){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/webp",quality));
    if(blob?.type==="image/webp"&&blob.size<=byteLimit)return blob;
    if(blob?.type!=="image/webp"){
     const jpg=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",quality));
     if(jpg?.type==="image/jpeg"&&jpg.size<=byteLimit)return jpg;
    }
   }
  }
  throw Error("Preview could not fit the storage budget.");
 }finally{canvas.width=1;canvas.height=1}
}
export async function makeGalleryPreviews({mediaType,file,driveUrl,browserKey}){
 const remote=!file,request=remote?driveMediaRequest(driveUrl,browserKey):null;
 if(remote&&!request)throw Error("Drive source cannot be accessed for optimization.");
 const src=file?URL.createObjectURL(file):request.url;
 const isVideo=mediaType==="video";let source;
 try{
  source=isVideo?await openVideoFrame(src,remote):await openImage(src,remote);
  const width=isVideo?source.videoWidth:source.naturalWidth,height=isVideo?source.videoHeight:source.naturalHeight;
  const preview=await encode(source,width,height,1600,PREVIEW_BYTES);
  const thumb=await encode(source,width,height,256,THUMB_BYTES);
  return {preview,thumb};
 }finally{
  if(source){source.removeAttribute("src");if(isVideo)source.load()}
  if(file)URL.revokeObjectURL(src);
 }
}
export async function uploadGalleryPreviews({api,albumId,media,file,browserKey}){
 if(!driveReference(media.src||media.url))throw Error("Invalid Drive source.");
 const driveUrl=media.src||media.url;
 const {preview,thumb}=await makeGalleryPreviews({mediaType:media.type,file,driveUrl,browserKey});
 const form=new FormData();
 form.append("highlightId",albumId);form.append("driveUrl",driveUrl);
 form.append("preview",preview,preview.type==="image/webp"?"preview.webp":"preview.jpg");
 form.append("thumb",thumb,thumb.type==="image/webp"?"thumb.webp":"thumb.jpg");
 const r=await api("/travel/preview",{method:"POST",body:form,form:true,signal:AbortSignal.timeout(45000)});
 if(!r.previewPath||!r.thumbPath||!r.preview||!r.thumb)throw Error("Preview storage unavailable.");
 return {previewPath:r.previewPath,thumbPath:r.thumbPath,preview:r.preview,thumb:r.thumb};
}
