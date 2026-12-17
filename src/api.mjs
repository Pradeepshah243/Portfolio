import { API_BASE, PROJECT_URL, PUBLIC_KEY } from './config.mjs';
export async function api(path,{method="GET",token,body,signal,form=false}={}){
  const headers={apikey:PUBLIC_KEY,Authorization:"Bearer "+(token||PUBLIC_KEY)};
  if(body!==undefined&&!form)headers["Content-Type"]="application/json";
  const res=await fetch(API_BASE+path,{method,headers,body:body===undefined?undefined:form?body:JSON.stringify(body),signal,cache:"no-store"});
  let data;try{data=await res.json()}catch{data={}}
  if(!res.ok||data.success===false)throw new Error(res.status===401?"Please sign in again.":res.status===403?"Your account does not have owner permission.":data.message||"The request could not be completed.");
  return data;
}
export async function signIn(email,password){
  const res=await fetch(PROJECT_URL+"/auth/v1/token?grant_type=password",{method:"POST",headers:{apikey:PUBLIC_KEY,"Content-Type":"application/json"},body:JSON.stringify({email,password})});
  const data=await res.json();
  if(!res.ok||!data.access_token)throw new Error("Sign-in failed. Check your credentials and account setup.");
  return data.access_token;
}
export async function signOut(token){
  try{await fetch(PROJECT_URL+"/auth/v1/logout",{method:"POST",headers:{apikey:PUBLIC_KEY,Authorization:"Bearer "+token}})}catch{}
}
