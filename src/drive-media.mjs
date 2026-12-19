// Only canonical Google Drive file URLs are accepted. Never embed arbitrary URLs.
const idPattern=/^[A-Za-z0-9_-]{10,150}$/;
const keyPattern=/^[A-Za-z0-9_-]{1,150}$/;
export function driveReference(value){
 if(typeof value!=="string"||value.length>1000)return null;
 try{
  const u=new URL(value);
  if(u.protocol!=="https:"||u.hostname!=="drive.google.com"||u.port||u.username||u.password)return null;
  const match=/^\/file\/d\/([A-Za-z0-9_-]+)(?:\/(?:view|preview|edit))?\/?$/.exec(u.pathname);
  const id=match?.[1]||(u.pathname==="/open"?u.searchParams.get("id"):"");
  const resourceKey=u.searchParams.get("resourcekey")||"";
  if(!idPattern.test(id||"")||(resourceKey&&!keyPattern.test(resourceKey)))return null;
  const suffix=resourceKey?"?resourcekey="+encodeURIComponent(resourceKey):"";
  return {id,resourceKey,view:"https://drive.google.com/file/d/"+id+"/view"+suffix,preview:"https://drive.google.com/file/d/"+id+"/preview"+suffix};
 }catch{return null}
}

// The browser key is intentionally public, restricted to the portfolio websites
// and Drive API. It must never be an OAuth client secret or access token.
export function driveBrowserKey(value){
 return typeof value==="string"&&/^AIza[A-Za-z0-9_-]{30,100}$/.test(value.trim())?value.trim():"";
}
export function driveMediaRequest(value,key,metadata=false){
 const ref=driveReference(value),browserKey=driveBrowserKey(key);
 if(!ref||!browserKey||(!metadata&&ref.resourceKey))return null;
 const url=new URL("https://www.googleapis.com/drive/v3/files/"+ref.id);
 url.searchParams.set("key",browserKey);
 if(metadata)url.searchParams.set("fields","thumbnailLink,size");
 else url.searchParams.set("alt","media");
 return {url:url.href,headers:ref.resourceKey?{"X-Goog-Drive-Resource-Keys":ref.id+"/"+ref.resourceKey}:{}};
}
export function driveThumbnailUrl(value){
 try{
  const url=new URL(value);
  return url.protocol==="https:"&&url.hostname.endsWith(".googleusercontent.com")&&!url.port&&!url.username&&!url.password?url.href:"";
 }catch{return ""}
}
