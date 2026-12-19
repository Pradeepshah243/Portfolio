import {defaults,fields,normalizeContent,safeUrl} from "./content.mjs";
import {esc,icon} from "./render.mjs";
import {api,signIn,signOut} from "./api.mjs";
import {runTravelUploadBatch} from "./travel-upload.mjs";
let token=null, data=normalizeContent(defaults),active="overview",trips=[],editingTrip=null,dirty=false,backendReady=false;
let savePhase="idle",saveInFlight=false,revision=0;
let travelUploadInFlight=false,travelUploadReport=null;
const root=document.getElementById("admin");
const tabs={overview:"Overview",projects:"Projects",profile:"Profile & contact",skills:"Skills",experience:"Experience",education:"Education",certificates:"Credentials",notes:"Journal",travel:"Travel gallery",socials:"Social links"};
const longFields=new Set(["intro","about","description","detail","summary","body"]);
const status=(message,state="info",saveFeedback=false)=>{let x=document.getElementById("admin-status")||document.getElementById("login-status");if(!x)return;x.textContent=message;x.className="alert";x.dataset.state=state;x.dataset.saveFeedback=String(saveFeedback);x.hidden=false};
function syncSaveButtons(){
 for(const b of root.querySelectorAll("[data-action=save-draft],[data-action=publish]")){
  const isDraft=b.dataset.action==="save-draft";
  const label=isDraft?"Save draft":"Publish changes";
  b.setAttribute("aria-label",label);
  b.disabled=saveInFlight;
  b.dataset.saveState=dirty&&!saveInFlight&&["saved","published"].includes(savePhase)?"idle":savePhase;
  b.textContent=isDraft?(saveInFlight&&savePhase==="saving"?"Saving…":!dirty&&["saved","published"].includes(savePhase)?"Draft saved ✓":label):(saveInFlight&&savePhase==="publishing"?"Publishing…":!dirty&&savePhase==="published"?"Published ✓":label);
 }
 const signout=root.querySelector("[data-action=logout]");if(signout)signout.disabled=saveInFlight;
}
function markDirty(){
 revision++;dirty=true;
 if(!saveInFlight){
  const wasSaved=["saved","published"].includes(savePhase);savePhase="idle";
  syncSaveButtons();if(wasSaved)status("Unsaved changes. Select Save draft to keep them private.","info",true);
 }
}
function makeField(section,k,label,value,index){
 const id=section+"-"+index+"-"+k, name="field-"+k, bool=k==="featured", long=longFields.has(k);
 let input=bool?`<input id="${id}" data-key="${k}" name="${name}" type="checkbox" ${value?"checked":""}>`:long?`<textarea id="${id}" name="${name}" data-key="${k}" rows="${k==="body"?10:3}" maxlength="${k==="body"?18000:4000}">${esc(value)}</textarea>`:`<input id="${id}" data-key="${k}" name="${name}" value="${esc(value)}" type="${k==="email"?"email":"text"}" maxlength="${["photo","image","url","resume","repo","demo","github","linkedin","companyUrl"].includes(k)?5000:200}">`;
 const upload=["image","photo"].includes(k)?`<label class="small" for="${id}-upload">Upload a public image (optional)</label><input id="${id}-upload" type="file" accept="image/jpeg,image/png,image/webp" data-upload-asset="${k}">`:"";
 return `<div class="field"><label for="${id}">${esc(label)}</label>${input}${upload}</div>`;
}
function fieldPanel(section,v,index){return Object.entries(fields[section]).map(([k,title])=>makeField(section,k,title,v?.[k]??"",index)).join("")}
function layout(){
 root.innerHTML=`<div class="admin-toolbar"><div><h1>Publishing desk.</h1><p>Manage the public story, projects and content of your portfolio.</p></div><div class="admin-actions"><button class="btn secondary" data-action="save-draft">Save draft</button><button class="btn primary" data-action="publish">Publish changes</button><button class="btn secondary" data-action="logout">Sign out</button></div></div><div id="admin-status" role="status" aria-live="polite" hidden></div><div class="admin-shell"><nav class="admin-nav" aria-label="Dashboard sections"><div class="desk-name">pr. Publishing Desk<small>Portfolio workspace</small></div>${Object.entries(tabs).map(([k,v])=>`<button type="button" data-tab="${k}" aria-current="${active===k}">${esc(v)}</button>`).join("")}</nav><section class="admin-card" id="editor"></section></div>`;
 showTab(active);syncSaveButtons();
}
function showTab(tab){
 active=tab;root.querySelectorAll("[data-tab]").forEach(b=>b.setAttribute("aria-current",String(b.dataset.tab===tab)));
 const editor=document.getElementById("editor");if(!editor)return;
 if(tab==="overview"){const stats=[[data.projects.length,"Total projects"],[data.projects.filter(p=>p.featured).length,"Featured work"],[data.projects.filter(p=>p.status==="In development").length,"In development"],[data.certificates.length,"Credentials"]];editor.innerHTML=`<div class="admin-overview"><div class="admin-editor-title"><h2>Overview</h2><button class="btn primary" data-action="quick-project">New project</button></div><p class="subtle">Save private draft changes or publish them to the website.</p><div class="admin-overview-stat">${stats.map(([n,label])=>`<div><strong>${n}</strong><small>${label}</small></div>`).join("")}</div><div class="desk-overview-columns"><div class="desk-inventory"><h3>Project inventory</h3><div class="admin-overview-list">${data.projects.slice(0,5).map((v,i)=>`<div><span><strong>${esc(v.title)}</strong><br><small class="muted">${esc(v.category)} · ${esc(v.status)}</small></span><button class="btn secondary small" data-action="quick-edit" data-index="${i}">Edit</button></div>`).join("")}</div><button class="btn secondary small" data-tab="projects">View all projects</button></div><aside class="desk-publication"><h3>Publication</h3><div class="desk-snapshot"><div class="desk-snapshot-mark">pr.</div><h4>${esc(data.profile.name)}</h4><div class="desk-snapshot-intro"><img src="${esc(data.profile.photo)}" alt="Profile photo"><div><strong>${esc(data.profile.role)}</strong><p>Personal portfolio</p></div></div><div class="desk-snapshot-work">Selected work.</div></div><p class="subtle">Draft content is saved separately. Review before publishing.</p><a class="btn secondary small" href="/">Preview website</a><button class="btn primary small" data-action="publish">Publish changes</button><h3 style="margin-top:20px">Quick actions</h3><div class="quick-desk"><button class="btn secondary small" data-tab="profile">Update bio</button><button class="btn secondary small" data-action="quick-note">Write note</button><button class="btn secondary small" data-tab="travel">Travel albums</button></div></aside></div></div>`;syncSaveButtons();return}
 if(tab==="travel"){renderTravelAdmin();return}
 if(tab==="profile"){editor.innerHTML='<div class="admin-editor-title"><h2>Profile & contact</h2></div><p>Changes remain in a draft until you publish. Verify dates, URLs and professional claims.</p><div class="admin-fields" data-section="profile">'+fieldPanel("profile",data.profile,0)+'</div>';return;}
 const records=data[tab]||[];
 editor.innerHTML=`<div class="admin-editor-title"><h2>${esc(tabs[tab])}</h2><button class="btn secondary small" data-action="add-record">Add item</button></div><p>Expand an item to edit. Use only real projects, accurate dates and approved media.</p>${records.map((v,i)=>`<details class="record" data-record="${i}"><summary>${esc(v.title||"New item")}</summary><div class="admin-fields">${fieldPanel(tab,v,i)}</div><div class="admin-actions"><button class="btn secondary small" data-action="move-up" data-index="${i}" ${i?"":"disabled"}>Move up</button><button class="btn secondary small" data-action="move-down" data-index="${i}" ${i<records.length-1?"":"disabled"}>Move down</button><button class="btn secondary small danger-btn" data-action="remove-record" data-index="${i}">Remove from draft</button></div></details>`).join("")||'<div class="empty">No items yet.</div>'}`;
}
function readField(input){const k=input.dataset.key;let obj=active==="profile"?data.profile:data[active]?.[Number(input.closest("[data-record]")?.dataset.record)];if(!obj||!k)return;obj[k]=input.type==="checkbox"?input.checked:input.value;dirty=true}
root.addEventListener("input",e=>{if(e.target.matches("[data-key]"))readField(e.target);if(e.target.matches("[data-trip-key]")&&editingTrip)editingTrip[e.target.dataset.tripKey]=e.target.value;if(e.target.matches("[data-caption]")&&editingTrip?.photos?.[Number(e.target.dataset.caption)])editingTrip.photos[Number(e.target.dataset.caption)].caption=e.target.value});
root.addEventListener("change",async e=>{
 const input=e.target;if(input.matches("[data-upload-asset]")&&input.files?.length){
  const k=input.dataset.uploadAsset;const index=Number(input.closest("[data-record]")?.dataset.record);const target=active==="profile"?data.profile:data[active]?.[index];if(!target)return;
  const form=new FormData();form.append("file",input.files[0]);
  input.disabled=true;status("Uploading public image…");try{const result=await api("/portfolio/upload",{method:"POST",token,body:form,form:true});if(!safeUrl(result.url))throw Error("Invalid image URL");target[k]=result.url;markDirty();const field=input.closest(".field").querySelector("[data-key]");field.value=result.url;status("Image uploaded. Save or publish the draft to display it.","success")}catch(err){status(err.message,"error")}finally{input.disabled=false;input.value=""}
 }
 if(input.matches("[data-travel-upload]")&&input.files?.length&&editingTrip){
  if(travelUploadInFlight)return;
  const type=input.dataset.travelUpload,target=editingTrip,files=[...input.files];
  travelUploadInFlight=true;
  const controls=[...root.querySelectorAll("button,input[data-travel-upload]")].map(el=>[el,el.disabled]);
  for(const [el] of controls)el.disabled=true;
  try{
   const result=await runTravelUploadBatch(files,{
    kind:type,existingCount:target.photos.length,
    upload:async file=>{const form=new FormData();form.append("file",file);form.append("highlightId",target.id);form.append("type",type);return api("/travel/upload",{method:"POST",token,body:form,form:true})},
    onSuccess:media=>{if(type==="cover"){target.cover=media.url;target.coverStoragePath=media.storagePath}else{target.photos.push({src:media.url,type:media.type,storagePath:media.storagePath,caption:""})}},
    onProgress:progress=>{travelUploadReport={...progress,inFlight:true};renderUploadReport();status(uploadSummary(travelUploadReport),"info")}
   });
   travelUploadReport={...result,inFlight:false};
   status(uploadSummary(travelUploadReport),result.failed.length?"error":"success");
  }finally{
   travelUploadInFlight=false;
   for(const [el,wasDisabled] of controls)el.disabled=wasDisabled;
   input.value="";renderTravelAdmin();
  }
 }
});
function uploadSummary(report){
 if(report.inFlight)return `Uploading: ${report.processed}/${report.total} processed · ${report.succeeded} uploaded · ${report.failed.length} failed. Please keep this page open.`;
 return `${report.succeeded} of ${report.total} uploaded${report.failed.length?`; ${report.failed.length} failed`:""}. ${report.succeeded?"Save album to make the uploaded media visible.":"Review the failed files and try again."}`;
}
function renderUploadReport(){
 const box=document.getElementById("travel-upload-report");if(!box)return;
 const r=travelUploadReport;box.hidden=!r;if(!r)return;
 box.dataset.state=r.inFlight?"info":r.failed.length?"error":"success";
 box.innerHTML=`<strong>${esc(uploadSummary(r))}</strong>${r.inFlight?`<progress max="${r.total}" value="${r.processed}" style="display:block;width:100%;margin-top:8px" aria-label="Upload progress"></progress>`:""}${r.failed.length?`<ul style="padding-left:18px;margin:8px 0 0;overflow-wrap:anywhere">${r.failed.map(f=>`<li>${esc(f.name)}: ${esc(f.reason)}</li>`).join("")}</ul>`:""}`;
}
async function loadTrips(){const result=await api("/travel/admin",{token});trips=Array.isArray(result.highlights)?result.highlights:[];renderTravelAdmin();}
function renderTravelAdmin(){const editor=document.getElementById("editor");if(!editor||active!=="travel")return;if(!editingTrip){
 editor.innerHTML='<div class="admin-editor-title"><h2>Travel albums</h2><button class="btn secondary small" data-action="add-trip">Add album</button></div><p>Existing albums remain intact. An album with zero valid media cannot crash the public site.</p><button class="btn secondary small" data-action="refresh-trips">Refresh albums</button>'+trips.map((t,i)=>`<div class="record"><h3>${esc(t.title)}</h3><p>${esc(t.location)} · ${esc(t.date)} · ${Array.isArray(t.photos)?t.photos.length:0} media</p><button class="btn secondary small" data-action="edit-trip" data-index="${i}">Edit album</button></div>`).join("");return}
 const t=editingTrip;editor.innerHTML=`<h2>${esc(t.title||"New album")}</h2><div class="admin-fields">${["title","location","date"].map(k=>`<div class="field"><label for="trip-${k}">${k[0].toUpperCase()+k.slice(1)}</label><input id="trip-${k}" data-trip-key="${k}" value="${esc(t[k])}" maxlength="150"></div>`).join("")}</div><div class="field"><label for="cover-file">Cover image</label>${safeUrl(t.cover)?`<img src="${esc(t.cover)}" alt="Current cover" width="180" height="100">`:""}<input id="cover-file" type="file" accept="image/*" data-travel-upload="cover"></div><div class="field"><label for="photo-files">Add photos and videos</label><input id="photo-files" type="file" multiple accept="image/*,video/mp4,video/webm" data-travel-upload="photo"><small class="muted">JPEG, PNG, WebP, MP4 or WebM. Images up to 10 MB, videos up to 30 MB. Compatible photos are resized or converted when needed.</small></div><div id="travel-upload-report" class="alert" role="status" aria-live="polite" hidden></div><p><strong>${t.photos.length} media in this album</strong></p><div class="travel-admin-media">${t.photos.map((p,i)=>`<div class="media-row">${safeUrl(p.src)&&p.type!=="video"?`<img src="${esc(p.src)}" alt="Media ${i+1}" loading="lazy">`:"<p>Video or unavailable preview</p>"}<div class="field"><label for="caption-${i}">Caption</label><input id="caption-${i}" data-caption="${i}" value="${esc(p.caption)}" maxlength="1000"></div>${p.type!=="video"&&safeUrl(p.src)?`<button type="button" class="btn secondary small" data-action="use-cover" data-index="${i}">Use as cover</button>`:""}<button class="btn secondary small danger-btn" data-action="remove-media" data-index="${i}">Remove from album</button></div>`).join("")}</div><div class="admin-actions" style="margin-top:20px"><button class="btn primary" data-action="save-trip">Save album</button><button class="btn secondary" data-action="cancel-trip">Cancel</button>${t.existing?'<button class="btn secondary danger-btn" data-action="delete-trip">Remove album</button>':""}</div><p>Removing an album or media entry does not permanently erase stored files.</p>`;renderUploadReport();
}
function setBusy(b,value){if(b)b.disabled=value}
root.addEventListener("click",async e=>{
 const b=e.target.closest("button");if(!b||b.closest("form")||saveInFlight||travelUploadInFlight)return;const action=b.dataset.action;
 if(b.dataset.tab){if(editingTrip&&b.dataset.tab!=="travel"&&!confirm("Leave the travel editor without saving?"))return;editingTrip=null;travelUploadReport=null;showTab(b.dataset.tab);if(active==="travel"){try{await loadTrips()}catch(err){status(err.message,"error")}}return}
 if(!action)return;const index=Number(b.dataset.index);
 if(action==="quick-project"||action==="quick-note"){showTab(action==="quick-project"?"projects":"notes");document.querySelector("[data-action=add-record]").click();return}
 if(action==="quick-edit"){showTab("projects");root.querySelectorAll("details[data-record]")[index].open=true;return}
 if(action==="add-record"){let obj=Object.fromEntries(Object.keys(fields[active]).map(k=>[k,k==="featured"?false:""]));if("id" in obj)obj.id="item-"+crypto.randomUUID().slice(0,8);data[active].push(obj);markDirty();showTab(active);root.querySelector("details:last-of-type").open=true;return}
 if(action==="remove-record"){if(confirm("Remove this item from the draft? It will remain public until you publish.")){data[active].splice(index,1);markDirty();showTab(active)}return}
 if(action==="move-up"||action==="move-down"){const to=index+(action==="move-up"?-1:1);if(to>=0&&to<data[active].length){[data[active][index],data[active][to]]=[data[active][to],data[active][index]];markDirty();showTab(active)}return}
 if(action==="add-trip"){travelUploadReport=null;editingTrip={id:"trip-"+crypto.randomUUID(),title:"",date:"",location:"",cover:"",photos:[],existing:false};renderTravelAdmin();return}
 if(action==="edit-trip"){travelUploadReport=null;editingTrip={...structuredClone(trips[index]),photos:Array.isArray(trips[index].photos)?structuredClone(trips[index].photos):[],existing:true};renderTravelAdmin();return}
 if(action==="cancel-trip"){if(confirm("Discard unsaved album edits?")){editingTrip=null;travelUploadReport=null;renderTravelAdmin()}return}
 if(action==="use-cover"){const photo=editingTrip?.photos[index];if(!photo||photo.type==="video")return;editingTrip.cover=photo.src;editingTrip.coverStoragePath=photo.storagePath||"";renderTravelAdmin();status("Cover selected. Save the album to update its public highlight.","success");return}
 if(action==="remove-media"){editingTrip.photos.splice(index,1);renderTravelAdmin();return}
 if(action==="logout"){if(dirty&&!confirm("Sign out and discard unsaved edits?"))return;await signOut(token);token=null;location.reload();return}
 if(action==="save-draft"||action==="publish"){
  const publishing=action==="publish";
  if(publishing&&!confirm("Publish your current portfolio draft to the public website?"))return;
  const clean=normalizeContent(data),saveRevision=revision;
  let draftWritten=false;
  saveInFlight=true;savePhase=publishing?"publishing":"saving";syncSaveButtons();
  status(publishing?"Publishing your portfolio…":"Saving your private draft…","info",true);
  try{
   await api("/portfolio/draft",{method:"PUT",token,body:{content:clean}});draftWritten=true;
   if(publishing)await api("/portfolio/publish",{method:"POST",token});
   const changed=revision!==saveRevision;
   if(!changed){data=clean;dirty=false;savePhase=publishing?"published":"saved";if(active==="overview")showTab(active)}
   else{savePhase="idle";dirty=true}
   status((publishing?"Published successfully. Visitors will see these changes on refresh.":"Draft saved. Public content has not changed.")+(changed?" Newer edits are still unsaved.":""),"success",true);
  }catch(err){
   savePhase=draftWritten?"saved":"error";
   if(draftWritten&&revision===saveRevision){data=clean;dirty=false}
   status((publishing&&draftWritten?"Draft saved, but publication failed: ":"Save failed: ")+err.message,"error",true);
  }finally{saveInFlight=false;syncSaveButtons()}
  return;
 }
 setBusy(b,true);
 try{
  if(action==="refresh-trips"){await loadTrips();status("Albums refreshed.","success")}
  else if(action==="save-trip"){
   const t=editingTrip;if(!t.title.trim()||!t.location.trim()||!t.date.trim())throw Error("Enter title, location and date.");
   const endpoint=t.existing?"/travel/highlights/"+encodeURIComponent(t.id):"/travel/highlights";
   await api(endpoint,{method:t.existing?"PUT":"POST",token,body:t});editingTrip=null;travelUploadReport=null;await loadTrips();status("Album saved.","success");
  }else if(action==="delete-trip"){if(!confirm("Remove this album from the public website? Stored files will remain."))return;await api("/travel/highlights/"+encodeURIComponent(editingTrip.id),{method:"DELETE",token});editingTrip=null;await loadTrips();status("Album removed.","success")}
 }catch(err){status(err.message,"error")}finally{setBusy(b,false)}
});
root.addEventListener("submit",async e=>{if(e.target.id!=="login-form")return;e.preventDefault();const form=e.target,button=form.querySelector("button"),f=new FormData(form);setBusy(button,true);status("Signing in…");
 try{const session=await signIn(f.get("email"),f.get("password"));form.querySelector("[type=password]").value="";const result=await api("/portfolio/admin",{token:session});token=session;backendReady=true;data=normalizeContent(result.draft||result.published||defaults);savePhase=result.draft?"saved":"idle";layout();status(result.draft?"Signed in. Your saved draft has been restored.":"Signed in. Edits are private until published.","success")}catch(err){token=null;form.querySelector("[type=password]").value="";status(err.message+" If the new backend has not been deployed, contact the site owner.","error")}finally{setBusy(button,false)}});
window.addEventListener("beforeunload",e=>{if(dirty||editingTrip){e.preventDefault();e.returnValue=""}});
