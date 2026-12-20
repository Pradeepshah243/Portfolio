import { API_BASE, PROJECT_URL, PUBLIC_KEY } from './config.mjs';

const REFRESH_MARGIN_MS=60_000;
const SIGN_IN_AGAIN="Your admin session has ended. Please sign in again.";
const REFRESH_UNAVAILABLE="Could not refresh your admin session. Check your connection and try again.";
const authHeaders={apikey:PUBLIC_KEY,"Content-Type":"application/json"};
const readJson=async response=>{try{return (await response.json())||{}}catch{return {}}};

function parseSession(data){
  const receivedAt=Date.now();
  const duration=Number(data.expires_in);
  const absolute=Number(data.expires_at);
  const expiries=[duration>0?receivedAt+duration*1000:Infinity,absolute>0?absolute*1000:Infinity];
  const expiresAt=Math.min(...expiries);
  if(typeof data.access_token!=="string"||!data.access_token||typeof data.refresh_token!=="string"||!data.refresh_token||!Number.isFinite(expiresAt))throw Error("Invalid auth session.");
  return {accessToken:data.access_token,refreshToken:data.refresh_token,expiresAt};
}

async function tokenRequest(grant,body){
  const response=await fetch(PROJECT_URL+"/auth/v1/token?grant_type="+grant,{method:"POST",headers:authHeaders,body:JSON.stringify(body),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(20_000)});
  return {response,data:await readJson(response)};
}

// One private session per signed-in dashboard. No password, access token, or
// refresh token is persisted to browser storage. Rotate refresh tokens serially.
class OwnerSession{
  #session;
  #refreshing=null;
  #closed=false;
  constructor(data){this.#session=parseSession(data)}
  #requireOpen(){if(this.#closed||!this.#session)throw Error(SIGN_IN_AGAIN)}
  async #renew(){
    if(!this.#session)throw Error(SIGN_IN_AGAIN);
    if(this.#refreshing)return this.#refreshing;
    const refreshToken=this.#session.refreshToken;
    this.#refreshing=(async()=>{
      let result;
      try{result=await tokenRequest("refresh_token",{refresh_token:refreshToken})}
      catch{throw Error(REFRESH_UNAVAILABLE)}
      const {response,data}=result;
      if(!response.ok){
        if([400,401,403].includes(response.status)&&data.error_code!=="over_request_rate_limit"){
          this.#session=null;
          throw Error(SIGN_IN_AGAIN);
        }
        throw Error(REFRESH_UNAVAILABLE);
      }
      try{this.#session=parseSession(data)}catch{throw Error(REFRESH_UNAVAILABLE)}
    })();
    try{await this.#refreshing}finally{this.#refreshing=null}
  }
  async accessToken(){
    this.#requireOpen();
    if(this.#refreshing)await this.#refreshing;
    else if(this.#session.expiresAt<=Date.now()+REFRESH_MARGIN_MS)await this.#renew();
    this.#requireOpen();
    return this.#session.accessToken;
  }
  async afterRejection(rejectedToken){
    this.#requireOpen();
    if(this.#refreshing)await this.#refreshing;
    else if(this.#session.accessToken===rejectedToken)await this.#renew();
    this.#requireOpen();
    return this.#session.accessToken;
  }
  reject(token){
    if(this.#session?.accessToken===token&&!this.#refreshing)this.#session=null;
  }
  async close(){
    if(this.#closed)return;
    this.#closed=true;
    // Block new API requests immediately, then revoke the latest rotated session
    // even if logout overlaps an already-running refresh.
    try{
      if(this.#refreshing)await this.#refreshing;
      else if(this.#session?.expiresAt<=Date.now()+REFRESH_MARGIN_MS)await this.#renew();
    }catch{}
    const access=this.#session?.accessToken;
    this.#session=null;
    if(access)try{await fetch(PROJECT_URL+"/auth/v1/logout",{method:"POST",headers:{apikey:PUBLIC_KEY,Authorization:"Bearer "+access},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(20_000)})}catch{}
  }
}

// Retry only authentication failures emitted by the owner middleware or JWT
// gateway, which occur before an upload/save mutation runs. A Drive OAuth error
// can also be 401, but must show its own reconnect guidance, without replay.
function isOwnerAuthError(res,data){
  if(res.status!==401)return false;
  const message=String(data.message||data.msg||data.error||"");
  return /^Authentication required\.?$/i.test(message)||/^(?:Invalid JWT|JWT expired|Missing (?:authorization header|JWT)|Invalid (?:access )?token|Token expired)\.?$/i.test(message)||data.code==="PGRST301";
}
export async function api(path,{method="GET",token,body,signal,form=false}={}){
  const session=token instanceof OwnerSession?token:null;
  if(token&&!session)throw Error(SIGN_IN_AGAIN);
  const send=async access=>{
    const headers={apikey:PUBLIC_KEY,Authorization:"Bearer "+access};
    if(body!==undefined&&!form)headers["Content-Type"]="application/json";
    const res=await fetch(API_BASE+path,{method,headers,body:body===undefined?undefined:form?body:JSON.stringify(body),signal,cache:"no-store"});
    return {res,data:await readJson(res)};
  };
  let access=session?await session.accessToken():PUBLIC_KEY;
  let {res,data}=await send(access);
  if(session&&isOwnerAuthError(res,data)){
    access=await session.afterRejection(access);
    ({res,data}=await send(access));
    if(isOwnerAuthError(res,data))session.reject(access);
  }
  if(!res.ok||data.success===false){
    const message=res.status===403?"Your account does not have owner permission."
      :isOwnerAuthError(res,data)?SIGN_IN_AGAIN
      :data.message|| (res.status===401?"Authentication failed. Please sign in again.":"The request could not be completed.");
    throw Error(message);
  }
  return data;
}
export async function signIn(email,password){
  const {response,data}=await tokenRequest("password",{email,password});
  if(!response.ok)throw Error("Sign-in failed. Check your credentials and account setup.");
  try{return new OwnerSession(data)}catch{throw Error("Sign-in failed. Check your credentials and account setup.")}
}
export async function signOut(token){
  if(token instanceof OwnerSession)await token.close();
}
