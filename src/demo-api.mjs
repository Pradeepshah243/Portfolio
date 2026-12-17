// Only copied into dist-demo by the local demo build. Never part of production.
const demoOrigin = location.hostname === "127.0.0.1" || location.hostname === "localhost";
if(!demoOrigin) throw Error("Demo mode is restricted to localhost.");
export async function api(path,{method="GET",body,signal,form=false}={}){
  const headers={"X-Portfolio-Demo":"1"};
  let payload;
  if(form){
    const file=body.get("file");
    if(!(file instanceof File))throw Error("Choose a file first.");
    headers["Content-Type"]=file.type;
    headers["X-Demo-Upload-Kind"]=body.get("type")||"image";
    payload=file;
  }else if(body!==undefined){headers["Content-Type"]="application/json";payload=JSON.stringify(body);}
  const res=await fetch("/__demo"+path,{method,headers,body:payload,signal,cache:"no-store"});
  let data;try{data=await res.json()}catch{data={}}
  if(!res.ok||data.success===false)throw Error(data.message||"Local demo request failed.");
  return data;
}
export async function signIn(){return "local-demo-only";}
export async function signOut(){}
