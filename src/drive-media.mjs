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
