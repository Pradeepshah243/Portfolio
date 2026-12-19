import { defaults, normalizeContent, safeUrl } from './content.mjs';
import { esc, icon, renderSite, renderFooter, renderSpotlight } from './render.mjs';
import { api } from './api.mjs';
import { driveReference, driveBrowserKey, driveMediaRequest, driveThumbnailUrl } from './drive-media.mjs';
let content=normalizeContent(defaults), filter="Featured", tripList=[], gallery=null, galleryIndex=0, opener, selectedProject="solutions-path";
let browserDriveKey="", thumbObserver, albumObserver, activeGallery=null, galleryDirection=1, galleryCleanup=()=>{};
const thumbnailCache=new Map(),optimizedCache=new Map();
// Keep just one warm original; all other speculative requests are small thumbnails.
let warmOriginal=null, warmTimer;
const main=document.getElementById("main");
const footer=document.getElementById("footer");
const dialog=document.getElementById("detail-dialog");
const modalTitle=document.getElementById("dialog-title");
const modalContent=document.getElementById("dialog-content");
const mobileMenu=document.getElementById("public-nav"),menuToggle=document.getElementById("menu-toggle");
function toggleMenu(open){mobileMenu.classList.toggle("open",open);menuToggle.setAttribute("aria-expanded",String(open));menuToggle.setAttribute("aria-label",open?"Close navigation":"Open navigation");menuToggle.innerHTML=icon(open?"close":"menu",21)}
menuToggle.addEventListener("click",()=>toggleMenu(!mobileMenu.classList.contains("open")));
mobileMenu.addEventListener("click",e=>{if(e.target.closest("a"))toggleMenu(false)});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&mobileMenu.classList.contains("open")){toggleMenu(false);menuToggle.focus()}});
window.addEventListener("resize",()=>{if(innerWidth>610)toggleMenu(false)});
function selectProject(id){const visible=[...main.querySelectorAll(".work-index-row:not([hidden])")];let button=visible.find(b=>b.dataset.selectProject===id)||visible[0];selectedProject=button?.dataset.selectProject||"";for(const b of main.querySelectorAll(".work-index-row")){const chosen=b===button;b.classList.toggle("active",chosen);b.setAttribute("aria-pressed",String(chosen))}const p=content.projects.find(p=>p.id===selectedProject);const holder=document.getElementById("projectSpotlight");holder.innerHTML=renderSpotlight(p,content.projects.indexOf(p));setImageFallback(holder)}
function applyFilter(value){
  const cards=[...main.querySelectorAll(".work-index-row")];const buttons=[...main.querySelectorAll("[data-filter]")];if(!buttons.some(b=>b.dataset.filter===value))value="All";filter=value;
  buttons.forEach(b=>{b.classList.toggle("active",b.dataset.filter===value);b.setAttribute("aria-pressed",String(b.dataset.filter===value))});
  let count=0;cards.forEach(c=>{const visible=value==="All"||(value==="Featured"&&c.dataset.featured==="true")||c.dataset.category===value;c.hidden=!visible;if(visible)count++});
  if(value==="Featured"&&!count&&cards.length)return applyFilter("All");
  main.querySelector("#project-count").textContent=count+" "+(count===1?"project":"projects");
  main.querySelector("#no-projects").hidden=!!count;selectProject(selectedProject)
}
function setImageFallback(root){
  root.querySelectorAll("img").forEach(img=>{
    const replace=()=>{if(img.dataset.portrait!==undefined&&img.getAttribute("src")!=="/images/profile/portrait.webp"){img.src="/images/profile/portrait.webp";return}
      if(img.dataset.projectImage!==undefined){const holder=img.parentElement;img.remove();holder.classList.remove("has-image");holder.innerHTML='<span class="art-heading">'+esc(content.projects.find(p=>p.id===selectedProject)?.title||"Project")+'</span>';return}
      if(img.closest(".album-cover")){img.remove();return}
      if(img.closest(".gallery-media"))img.replaceWith(Object.assign(document.createElement("p"),{textContent:"This media item could not be loaded."}));
    };
    img.addEventListener("error",replace,{once:true});if(img.complete&&!img.naturalWidth)replace();
  });
}
function render(d){content=normalizeContent(d);main.innerHTML=renderSite(content);footer.innerHTML=renderFooter(content);document.getElementById("brand-name").textContent=content.profile.name;applyFilter(filter);setImageFallback(main);renderTravel();}
function showModal(title,html,button){
  galleryCleanup();galleryCleanup=()=>{};activeGallery=null;thumbObserver?.disconnect();
  if(!dialog.open){opener=button||document.activeElement;dialog.showModal();}
  modalTitle.textContent=title;modalContent.innerHTML=html;setImageFallback(modalContent);
  document.getElementById("close-dialog").focus();
}
const link=(url,label)=>safeUrl(url)?'<a class="btn secondary" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+" "+icon("external",16)+"</a>":"";
function showProject(id,button){const p=content.projects.find(x=>x.id===id);if(!p)return;gallery=null;showModal(p.title,'<span class="overline">'+esc(p.category)+" · "+esc(p.status)+'</span><h3 style="margin-top:9px">'+esc(p.summary)+'</h3><p>'+esc(p.detail)+'</p><p><strong>Technologies:</strong> '+esc(p.stack)+'</p><div class="modal-actions">'+link(p.demo,"Live website")+link(p.repo,"Source code")+'</div>',button);}
function showNote(id,button){const n=content.notes.find(x=>x.id===id);if(!n)return;gallery=null;showModal(n.title,'<span class="overline">'+esc(n.category)+'</span><p style="margin-top:12px">'+esc(n.summary)+'</p><p>'+esc(n.body)+'</p>',button);}
function normalizeTrips(raw){return (Array.isArray(raw)?raw:[]).slice(0,100).filter(x=>x&&typeof x==="object"&&typeof x.title==="string"&&x.title.trim()).map((x,i)=>({id:String(x.id||i),title:x.title.trim().slice(0,150),date:String(x.date||"").slice(0,80),location:String(x.location||"").slice(0,100),cover:safeUrl(typeof x.cover==="string"?x.cover:x.cover?.src),photos:(Array.isArray(x.photos)?x.photos:[]).filter(p=>p&&(p.provider==="drive"?driveReference(p.src):safeUrl(p.src||p.url))).slice(0,250).map(p=>({src:p.provider==="drive"?driveReference(p.src).view:safeUrl(p.src||p.url),provider:p.provider==="drive"?"drive":"supabase",preview:p.provider==="drive"?safeUrl(p.preview):"",thumb:p.provider==="drive"?safeUrl(p.thumb):"",type:p.type==="video"?"video":"image",caption:typeof p.caption==="string"?p.caption.slice(0,1000):""}))}));}
function monthYear(value){const m=/^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(value);if(!m||Number(m[2])<1||Number(m[2])>12)return value;return new Intl.DateTimeFormat("en",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(Date.UTC(Number(m[1]),Number(m[2])-1,1)))}
function renderTravel(){
  const grid=document.getElementById("travel-grid"),status=document.getElementById("travel-status");if(!grid)return;
  status.textContent=tripList.length?"":"No travel albums published yet.";
  document.getElementById("travel-hint").hidden=!tripList.length;grid.replaceChildren();
  albumObserver?.disconnect();
  if("IntersectionObserver" in window&&browserDriveKey){albumObserver=new IntersectionObserver((entries,observer)=>{for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);const trip=tripList[Number(entry.target.dataset.travel)];const first=trip?.photos.find(p=>p.provider==="drive");if(first){warmThumbnail(first);warmOptimizedPreview(first)}}},{rootMargin:"250px 0px",threshold:0.01})}
  for(const [i,t] of tripList.entries()){
    const button=document.createElement("button");button.type="button";button.className="album-card";button.dataset.travel=String(i);button.setAttribute("aria-label","Open "+t.title+" album");
    const cover=t.cover||t.photos.find(p=>p.type==="image"&&p.provider!=="drive")?.src;
    button.innerHTML='<span class="album-ring"><span class="album-cover">'+icon("image",42)+(cover?'<img src="'+esc(cover)+'" alt="'+esc(t.title)+' cover photo" loading="lazy" decoding="async">':"")+'</span></span><span class="album-meta"><strong>'+esc(t.title)+'</strong><small>'+esc(monthYear(t.date)||t.location)+'</small></span>';
    grid.appendChild(button);albumObserver?.observe(button);
  }setImageFallback(grid);
}
function drivePreview(stage,ref,item){
  stage.replaceChildren();
  const frame=document.createElement("iframe");
  frame.title=item.caption||"Google Drive "+item.type;frame.src=ref.preview;
  frame.allow="fullscreen";frame.allowFullscreen=true;frame.referrerPolicy="no-referrer";
  const view=document.createElement("a");view.className="drive-fallback";view.href=ref.view;view.target="_blank";view.rel="noopener noreferrer";view.textContent="Open in Google Drive";
  stage.className="drive-gallery-media";stage.append(frame,view);
  return ()=>{frame.remove();view.remove()};
}
// Metadata and decoded small previews share an expiring, bounded in-memory cache.
function thumbnailEntry(item,priority="low"){
  const direct=item.thumb||item.preview,request=direct?null:driveMediaRequest(item.src,browserDriveKey,true);
  if(!direct&&!request)return null;
  const cached=thumbnailCache.get(item.src);
  if(cached&&cached.until>Date.now()){
    thumbnailCache.delete(item.src);thumbnailCache.set(item.src,cached);return cached;
  }
  const entry={until:Date.now()+600000,promise:null,image:null,pendingImage:null,priority};
  entry.promise=direct?Promise.resolve({url:direct,size:0}):fetch(request.url,{headers:request.headers,referrerPolicy:"strict-origin-when-cross-origin",signal:AbortSignal.timeout(12000),priority})
    .then(r=>r.ok?r.json():null).then(data=>({url:driveThumbnailUrl(data?.thumbnailLink),size:Number(data?.size)||0})).catch(()=>({url:"",size:0}))
    .then(info=>{if(!info.url)entry.until=Date.now()+30000;return info});
  if(thumbnailCache.size>=80)thumbnailCache.delete(thumbnailCache.keys().next().value);
  thumbnailCache.set(item.src,entry);return entry;
}
function warmThumbnail(item,priority="low"){
  const entry=thumbnailEntry(item,priority);if(!entry)return Promise.resolve(null);
  if(priority==="high"){entry.priority=priority;if(entry.pendingImage)entry.pendingImage.fetchPriority=priority;}
  if(!entry.image)entry.image=entry.promise.then(({url})=>{
    if(!url)return null;
    return new Promise(resolve=>{
      const image=new Image();image.decoding="async";image.referrerPolicy="strict-origin-when-cross-origin";image.fetchPriority=entry.priority;entry.pendingImage=image;
      let settled=false;
      const finish=result=>{if(settled)return;settled=true;clearTimeout(timer);image.onload=null;image.onerror=null;entry.pendingImage=null;resolve(result)};
      const timer=setTimeout(()=>{entry.until=Date.now()+30000;image.removeAttribute("src");finish(null)},12000);
      image.onload=()=>finish(image.naturalWidth?image:null);
      image.onerror=()=>{entry.until=Date.now()+30000;finish(null)};
      image.src=url;
    });
  });
  return entry.image;
}
function cancelWarmOriginal(){
  clearTimeout(warmTimer);
  if(warmOriginal){warmOriginal.image.onload=null;warmOriginal.image.onerror=null;warmOriginal.image.removeAttribute("src");warmOriginal=null}
}
function warmNextPhoto(stage,item){
  clearTimeout(warmTimer);
  if(!gallery||!browserDriveKey)return;
  const photos=gallery.photos,n=photos.length;
  if(n<2)return;
  const next=photos[(galleryIndex+galleryDirection+n)%n];
  const other=photos[(galleryIndex-galleryDirection+n)%n];
  for(const p of [next,other])if(p?.provider==="drive")warmThumbnail(p);
  // Never prefetch video originals, respect data-saving/slow connections, and cap one photo at 4 MB.
  const connection=navigator.connection;
  if(next?.preview){warmOptimizedPreview(next);return}
  if(item.type!=="image"||next?.provider!=="drive"||next.type!=="image"||connection?.saveData||/2g|3g/.test(connection?.effectiveType||""))return;
  const byteLimit=innerWidth<=750&&!connection?2*1024*1024:4*1024*1024; // A smaller budget on mobile browsers without network information.
  const request=driveMediaRequest(next.src,browserDriveKey),entry=thumbnailEntry(next);
  if(!request||!entry||warmOriginal?.src===request.url)return;
  warmTimer=setTimeout(async()=>{
    const info=await entry.promise;
    if(!stage.isConnected||!info.size||info.size>byteLimit||warmOriginal?.src===request.url)return;
    cancelWarmOriginal();
    const image=new Image();image.decoding="async";image.referrerPolicy="strict-origin-when-cross-origin";image.fetchPriority="low";
    const record={src:request.url,image};warmOriginal=record;
    image.onerror=()=>{if(warmOriginal===record)warmOriginal=null};
    image.src=request.url;
  },250);
}
function warmOptimizedPreview(item,priority="low"){
  if(!item?.preview)return Promise.resolve(null);
  const cached=optimizedCache.get(item.preview);
  if(cached){optimizedCache.delete(item.preview);optimizedCache.set(item.preview,cached);if(priority==="high")cached.image.fetchPriority=priority;return cached.promise}
  const image=new Image();image.decoding="async";image.fetchPriority=priority;
  const entry={image,promise:null};
  entry.promise=new Promise(resolve=>{
    const done=ok=>{clearTimeout(timer);image.onload=null;image.onerror=null;if(!ok)optimizedCache.delete(item.preview);resolve(ok?image:null)};
    const timer=setTimeout(()=>done(false),15000);
    image.onload=()=>done(image.naturalWidth>0);image.onerror=()=>done(false);image.src=item.preview;
  });
  if(optimizedCache.size>=6)optimizedCache.delete(optimizedCache.keys().next().value);
  optimizedCache.set(item.preview,entry);return entry.promise;
}
function mountOptimizedPhoto(stage,item,ref){
  let disposed=false,childCleanup=()=>{};
  const status=document.createElement("span");status.className="drive-load-status";status.textContent="Loading photo…";stage.append(status);
  // The optimized photo is the default. Only download the original on explicit request.
  warmOptimizedPreview(item,"high").then(image=>{
    if(disposed||!stage.isConnected)return;
    if(!image){stage.replaceChildren();childCleanup=mountDriveMedia(stage,item,ref);return}
    childCleanup=mountPhotoResolution(stage,item,ref,image);
    warmNextPhoto(stage,item);
  });
  return ()=>{disposed=true;childCleanup()};
}
function mountPhotoResolution(stage,item,ref,optimized){
  let disposed=false,original=null,deadline,phase="preview";
  const photo=optimized.cloneNode(false);photo.alt=item.caption||gallery.title;photo.className="drive-native-media";
  const actions=document.createElement("div");actions.className="gallery-photo-actions";
  const note=document.createElement("span");note.className="gallery-photo-status";note.setAttribute("role","status");note.hidden=true;
  const buttons=document.createElement("div");buttons.className="gallery-photo-buttons";
  const full=document.createElement("button");full.type="button";full.className="gallery-full-resolution";full.textContent="Full resolution";
  const view=document.createElement("a");view.className="gallery-full-resolution";view.href=ref.view;view.target="_blank";view.rel="noopener noreferrer";view.textContent="Open original in Drive";view.hidden=true;
  buttons.append(full,view);actions.append(note,buttons);stage.replaceChildren(photo,actions);
  function resetOriginal(){
    clearTimeout(deadline);
    if(original){original.onload=null;original.onerror=null;original.removeAttribute("src");original=null}
  }
  function fail(){
    if(disposed||phase!=="loading")return;
    resetOriginal();phase="failed";
    // The already visible optimized image stays intact on every failure.
    note.textContent="Original unavailable. Optimized photo shown.";note.hidden=false;
    full.disabled=false;full.textContent="Retry original";view.hidden=false;
  }
  function loadOriginal(){
    if(disposed||!stage.isConnected||phase==="loading")return;
    if(phase==="original"){
      stage.replaceChildren(photo,actions);resetOriginal();phase="preview";note.hidden=true;view.hidden=true;full.textContent="Full resolution";return
    }
    phase="loading";note.textContent="Loading full resolution…";note.hidden=false;view.hidden=true;
    full.disabled=true;full.textContent="Loading…";
    const request=driveMediaRequest(item.src,browserDriveKey);
    if(!request){fail();return}
    original=new Image();original.decoding="async";original.referrerPolicy="strict-origin-when-cross-origin";original.fetchPriority="high";
    const candidate=original;
    candidate.onload=()=>{
      if(disposed||phase!=="loading"||original!==candidate||!stage.isConnected)return;
      if(!candidate.naturalWidth){fail();return}
      clearTimeout(deadline);candidate.onload=null;candidate.onerror=null;
      // Keep the loaded original node rather than triggering another network request.
      candidate.alt=photo.alt;candidate.className=photo.className;stage.replaceChildren(candidate,actions);phase="original";note.hidden=true;view.hidden=false;
      full.disabled=false;full.textContent="Optimized view";
    };
    candidate.onerror=fail;
    deadline=setTimeout(fail,12000);candidate.src=request.url;
  }
  full.addEventListener("click",loadOriginal);
  return ()=>{disposed=true;resetOriginal();full.removeEventListener("click",loadOriginal)};
}
function mountDriveMedia(stage,item,ref){
  if(!browserDriveKey)return drivePreview(stage,ref,item);
  const request=driveMediaRequest(item.src,browserDriveKey),isVideo=item.type==="video";
  const status=document.createElement("span");status.className="drive-load-status";status.textContent=isVideo?"Loading video…":"Loading photo…";status.setAttribute("role","status");
  stage.append(status);
  let media=null,previewImage=null,deadline,startupDeadline,disposed=false,finished=false,previewCleanup=()=>{},started=false;
  const clear=()=>{clearTimeout(deadline);clearTimeout(startupDeadline)};
  const viewLink=()=>{const view=document.createElement("a");view.className="drive-fallback";view.href=ref.view;view.target="_blank";view.rel="noopener noreferrer";view.textContent="Open in Google Drive";return view};
  const fail=()=>{
    if(disposed||finished||!stage.isConnected)return;
    finished=true;clear();
    stopNative();
    // Drive supplies its own processed video player when the original codec,
    // network, or API response cannot be played natively. No error-click step.
    if(isVideo){previewCleanup=drivePreview(stage,ref,item);warmNextPhoto(stage,item);return}
    const message=document.createElement("span");message.textContent="Full-quality photo could not load.";
    const preview=document.createElement("button");preview.className="btn secondary";preview.type="button";preview.textContent="Try Drive preview";preview.addEventListener("click",()=>{previewCleanup=drivePreview(stage,ref,item)});
    const actions=document.createElement("div");actions.className="drive-media-error";actions.append(message,preview,viewLink());
    status.remove();stage.append(actions);
  };
  // Small preview and full-resolution image load in parallel; retain a visible photo while the original downloads.
  (item.preview?warmOptimizedPreview(item,"high"):warmThumbnail(item,"high")).then(image=>{
    if(!image||disposed||finished||!stage.isConnected)return;
    previewImage=image.cloneNode(false);previewImage.className="drive-instant-preview";previewImage.alt="";previewImage.setAttribute("aria-hidden","true");
    stage.classList.add("has-preview");stage.insertBefore(previewImage,stage.firstChild);
    status.textContent=isVideo?"Preparing video…":"Loading full quality…";
    if(isVideo&&media)media.poster=image.src;
  });
  if(!request){fail();return ()=>{disposed=true;clear();previewCleanup()}}
  // Reuse a warmed original if it matches the photo the visitor just selected.
  if(!isVideo&&warmOriginal?.src===request.url){
    media=warmOriginal.image;warmOriginal=null;
  }else{
    cancelWarmOriginal();media=document.createElement(isVideo?"video":"img");
  }
  media.className="drive-native-media";media.hidden=true;
  if(isVideo){media.controls=true;media.playsInline=true;media.preload="metadata"}
  else{media.alt=item.caption||gallery.title;media.decoding="async";media.referrerPolicy="strict-origin-when-cross-origin";media.fetchPriority="high"}
  const ready=()=>{
    if(disposed||finished||!stage.isConnected)return;
    finished=true;clear();status.remove();previewImage?.remove();stage.classList.remove("has-preview");media.hidden=false;warmNextPhoto(stage,item);
  };
  const error=()=>{if(finished&&media&&!media.hidden)finished=false;fail()};
  // If metadata loaded but initial playback cannot start, try the processed
  // player automatically. Do not interrupt a video once playback has started.
  const play=()=>{if(!started){clearTimeout(startupDeadline);startupDeadline=setTimeout(()=>{if(!started&&!disposed&&!media.paused){finished=false;fail()}},12000)}};
  const playing=()=>{started=true;clearTimeout(startupDeadline)};
  const pause=()=>clearTimeout(startupDeadline);
  media.addEventListener(isVideo?"loadedmetadata":"load",ready,{once:true});
  media.addEventListener("error",error,{once:true});
  if(isVideo){media.addEventListener("play",play);media.addEventListener("playing",playing);media.addEventListener("pause",pause)}
  stage.append(media);deadline=setTimeout(fail,isVideo?7000:30000);
  if(!media.getAttribute("src"))media.src=request.url;
  if(!isVideo&&media.complete&&media.naturalWidth)ready();
  function stopNative(){
    if(!media)return;
    const node=media;media=null;
    node.removeEventListener(isVideo?"loadedmetadata":"load",ready);node.removeEventListener("error",error);
    if(isVideo){node.removeEventListener("play",play);node.removeEventListener("playing",playing);node.removeEventListener("pause",pause)}
    node.removeAttribute("src");if(isVideo)node.load();node.remove();
  }
  return ()=>{disposed=true;clear();clearTimeout(warmTimer);previewCleanup();stopNative()};
}
async function mountDriveThumb(button,item){
  const image=await warmThumbnail(item);
  if(!button.isConnected||!image)return;
  if(button.querySelector("img"))return;
  const img=image.cloneNode(false);img.alt="";img.decoding="async";
  button.querySelector(".thumb-placeholder")?.remove();button.prepend(img);
}
function drawGallery(button){
  if(!gallery)return;
  if(!gallery.photos.length){showModal(gallery.title,'<p>No photos in this album yet.</p>',button);return}
  const previous=activeGallery===gallery?Number(modalContent.querySelector('[data-gallery-index][aria-pressed="true"]')?.dataset.galleryIndex):NaN;
  galleryIndex=(galleryIndex+gallery.photos.length)%gallery.photos.length;
  if(previous===galleryIndex)return;
  if(Number.isFinite(previous)){
    const n=gallery.photos.length;galleryDirection=(galleryIndex-previous+n)%n===n-1?-1:1;
  }else galleryDirection=1;
  const item=gallery.photos[galleryIndex],ref=item.provider==="drive"?driveReference(item.src):null;
  const media=ref?'<div class="drive-native-stage"></div>':item.type==="video"?'<video src="'+esc(item.src)+'" controls playsinline preload="metadata">Video playback is unavailable.</video>':'<img src="'+esc(item.src)+'" alt="'+esc(item.caption||gallery.title)+'" decoding="async">';
  if(activeGallery!==gallery||!dialog.open){
    const meta=[gallery.location,monthYear(gallery.date)].filter(Boolean).join(" · ");
    const thumbs=gallery.photos.length>1?'<div class="album-thumbs" aria-label="Select a photo or video">'+gallery.photos.map((p,i)=>'<button class="album-thumb" type="button" data-gallery-index="'+i+'" aria-label="View '+(p.type==="video"?"video ":"photo ")+(i+1)+'" aria-pressed="false">'+(p.provider==="drive"||p.type==="video"?'<span class="thumb-placeholder" aria-hidden="true">'+icon("image",21)+'</span>':'<img src="'+esc(p.src)+'" alt="" loading="lazy">')+(p.type==="video"?'<span class="thumb-play" aria-hidden="true">▶</span>':'')+'</button>').join("")+'</div>':"";
    showModal(gallery.title,'<p class="small muted">'+esc(meta)+'</p><div class="gallery-media"></div><p class="gallery-caption" hidden></p><div class="gallery-navigation"><button class="btn secondary" data-prev aria-label="Previous media" '+(gallery.photos.length<=1?"disabled":"")+'>Previous</button><span class="small muted gallery-position" aria-live="polite"></span><button class="btn secondary" data-next aria-label="Next media" '+(gallery.photos.length<=1?"disabled":"")+'>Next</button></div>'+thumbs,button);
    activeGallery=gallery;
    const strip=modalContent.querySelector(".album-thumbs"),photos=gallery.photos;
    if(strip){
      const driveThumbs=[...strip.querySelectorAll("button")].filter(b=>photos[Number(b.dataset.galleryIndex)]?.provider==="drive");
      if("IntersectionObserver" in window){
        thumbObserver=new IntersectionObserver((entries,observer)=>{for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);mountDriveThumb(entry.target,photos[Number(entry.target.dataset.galleryIndex)])}},{root:strip,rootMargin:"0px 100px",threshold:0.01});
        for(const b of driveThumbs)thumbObserver.observe(b);
      }else for(const b of driveThumbs)mountDriveThumb(b,photos[Number(b.dataset.galleryIndex)]);
    }
  }
  galleryCleanup();
  const holder=modalContent.querySelector(".gallery-media");
  holder.innerHTML=media;
  const caption=modalContent.querySelector(".gallery-caption");caption.textContent=item.caption;caption.hidden=!item.caption;
  modalContent.querySelector(".gallery-position").textContent=(galleryIndex+1)+" / "+gallery.photos.length;
  if(ref)galleryCleanup=item.preview&&item.type==="image"?mountOptimizedPhoto(holder.querySelector(".drive-native-stage"),item,ref):mountDriveMedia(holder.querySelector(".drive-native-stage"),item,ref);
  else{setImageFallback(holder);galleryCleanup=()=>{const video=holder.querySelector("video");if(video){video.removeAttribute("src");video.load()}}}
  const strip=modalContent.querySelector(".album-thumbs");if(!strip)return;
  for(const b of strip.querySelectorAll("button"))b.setAttribute("aria-pressed",String(Number(b.dataset.galleryIndex)===galleryIndex));
  const selected=strip.querySelector('[aria-pressed="true"]');
  if(selected){const outer=strip.getBoundingClientRect(),inner=selected.getBoundingClientRect();if(inner.left<outer.left)strip.scrollLeft+=inner.left-outer.left-5;else if(inner.right>outer.right)strip.scrollLeft+=inner.right-outer.right+5}
  const photos=gallery.photos,n=photos.length;
  for(const p of [photos[(galleryIndex+1)%n],photos[(galleryIndex-1+n)%n]])if(p?.provider==="drive"){warmThumbnail(p);warmOptimizedPreview(p)}
}
main.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.filter!==undefined)applyFilter(b.dataset.filter);else if(b.dataset.selectProject){selectProject(b.dataset.selectProject);if(innerWidth<=750)document.getElementById("projectSpotlight").scrollIntoView({block:"start",behavior:"smooth"})}else if(b.classList.contains("photo-toggle")){const state=b.classList.toggle("is-color");b.setAttribute("aria-pressed",String(state));b.setAttribute("aria-label",state?"Show black and white photograph":"Show original color photograph");b.querySelector(".photo-reveal-label").textContent=state?"View in black & white":"View in color"}else if(b.dataset.case)showProject(b.dataset.case,b);else if(b.dataset.note)showNote(b.dataset.note,b);else if(b.dataset.travel!==undefined){gallery=tripList[Number(b.dataset.travel)];galleryIndex=0;if(gallery?.cover){try{const url=new URL(gallery.cover,location.origin);const match=gallery.photos.findIndex(photo=>{const u=new URL(photo.src,location.origin);return u.origin===url.origin&&u.pathname===url.pathname});if(match>=0)galleryIndex=match}catch{}}drawGallery(b)}});
dialog.addEventListener("click",e=>{const b=e.target.closest("button");if(b?.dataset.prev!==undefined){galleryIndex--;drawGallery()}else if(b?.dataset.next!==undefined){galleryIndex++;drawGallery()}else if(b?.dataset.galleryIndex!==undefined){galleryIndex=Number(b.dataset.galleryIndex);drawGallery()}else if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
document.getElementById("close-dialog").addEventListener("click",()=>dialog.close());
dialog.addEventListener("close",()=>{galleryCleanup();galleryCleanup=()=>{};cancelWarmOriginal();activeGallery=null;gallery=null;thumbObserver?.disconnect();modalContent.replaceChildren();if(opener?.isConnected)opener.focus();});
dialog.addEventListener("keydown",e=>{if(!gallery||e.target.closest("video, iframe"))return;if(e.key==="ArrowLeft"){e.preventDefault();galleryIndex--;drawGallery()}if(e.key==="ArrowRight"){e.preventDefault();galleryIndex++;drawGallery()}});
let swipeStart=null;dialog.addEventListener("touchstart",e=>{swipeStart=gallery&&!e.target.closest("video, iframe, .album-thumbs, button, a")?e.changedTouches[0]?.clientX:null},{passive:true});dialog.addEventListener("touchend",e=>{if(!gallery||swipeStart===null)return;const dx=e.changedTouches[0].clientX-swipeStart;swipeStart=null;if(Math.abs(dx)>65){galleryIndex+=dx<0?1:-1;drawGallery()}},{passive:true});
applyFilter(filter);setImageFallback(main);
async function loadRemote(){
 const signal=AbortSignal.timeout(9000);
 const responses=await Promise.allSettled([api("/portfolio/content",{signal}),api("/travel/highlights",{signal})]);
 if(responses[0].status==="fulfilled"&&responses[0].value.content){render(responses[0].value.content)}
 if(responses[1].status==="fulfilled"){browserDriveKey=driveBrowserKey(responses[1].value.driveBrowserKey);tripList=normalizeTrips(responses[1].value.highlights);renderTravel()}
 else {const status=document.getElementById("travel-status");status.textContent="Travel gallery is temporarily unavailable. Please check back later.";}
}
loadRemote();
window.addEventListener("hashchange",()=>{const id=location.hash.slice(1);const target=document.getElementById(id);if(target)target.scrollIntoView({block:"start"});});
