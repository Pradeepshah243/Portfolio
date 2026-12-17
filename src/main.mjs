import { defaults, normalizeContent, safeUrl } from './content.mjs';
import { esc, icon, renderSite, renderFooter } from './render.mjs';
import { api } from './api.mjs';
let content=normalizeContent(defaults), filter="Featured", tripList=[], gallery=null, galleryIndex=0, opener;
const main=document.getElementById("main");
const footer=document.getElementById("footer");
const dialog=document.getElementById("detail-dialog");
const modalTitle=document.getElementById("dialog-title");
const modalContent=document.getElementById("dialog-content");
const themeToggle=document.getElementById("theme-toggle"), mobileMenu=document.getElementById("mobile-nav"), menuToggle=document.getElementById("menu-toggle");
function getTheme(){try{return localStorage.getItem("pr-theme")}catch{return null}}
function theme(t){document.documentElement.dataset.theme=t;themeToggle.innerHTML=icon(t==="light"?"moon":"sun",20);themeToggle.setAttribute("aria-label",t==="light"?"Switch to dark theme":"Switch to light theme");}
theme(["light","dark"].includes(getTheme())?getTheme():"dark");
themeToggle.addEventListener("click",()=>{const t=document.documentElement.dataset.theme==="dark"?"light":"dark";theme(t);try{localStorage.setItem("pr-theme",t)}catch{}});
function toggleMenu(open){mobileMenu.hidden=!open;menuToggle.setAttribute("aria-expanded",String(open));menuToggle.setAttribute("aria-label",open?"Close navigation":"Open navigation");menuToggle.innerHTML=icon(open?"close":"menu",21)}
menuToggle.addEventListener("click",()=>toggleMenu(mobileMenu.hidden));
mobileMenu.addEventListener("click",e=>{if(e.target.closest("a"))toggleMenu(false)});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!mobileMenu.hidden){toggleMenu(false);menuToggle.focus()}});
window.addEventListener("resize",()=>{if(innerWidth>760&&!mobileMenu.hidden)toggleMenu(false)});
function applyFilter(value){
  const cards=[...main.querySelectorAll(".project-card")];const buttons=[...main.querySelectorAll("[data-filter]")];if(!buttons.some(b=>b.dataset.filter===value))value="All";filter=value;
  buttons.forEach(b=>{b.classList.toggle("active",b.dataset.filter===value);b.setAttribute("aria-pressed",String(b.dataset.filter===value))});
  let count=0;cards.forEach(c=>{const visible=value==="All"||(value==="Featured"&&c.dataset.featured==="true")||c.dataset.category===value;c.hidden=!visible;if(visible)count++});
  if(value==="Featured"&&!count&&cards.length)return applyFilter("All");
  main.querySelector("#project-count").textContent=count+" "+(count===1?"project":"projects");
  main.querySelector("#no-projects").hidden=!!count;
}
function setImageFallback(root){
  root.querySelectorAll("img").forEach(img=>{
    const replace=()=>{if(img.dataset.portrait&&img.getAttribute("src")!=="/images/profile/portrait.webp"){img.src="/images/profile/portrait.webp";return}
      if(img.dataset.projectImage!==undefined){const holder=img.parentElement;img.remove();holder.innerHTML='<span class="art-icon">'+icon("code",36)+'</span><span class="art-title">'+esc(holder.closest("article")?.querySelector("h3")?.textContent||"Project")+'</span>';return}
      if(img.closest(".travel-cover")){img.remove();return}
      if(img.closest(".gallery-media"))img.replaceWith(Object.assign(document.createElement("p"),{textContent:"This media item could not be loaded."}));
    };
    img.addEventListener("error",replace,{once:true});if(img.complete&&!img.naturalWidth)replace();
  });
}
function render(d){content=normalizeContent(d);main.innerHTML=renderSite(content);footer.innerHTML=renderFooter(content);applyFilter(filter);setImageFallback(main);if(tripList.length)renderTravel();bindEnquiry();}
function bindEnquiry(){
  main.querySelector("#enquiry-form")?.addEventListener("submit",e=>{
    e.preventDefault();const email=content.profile.email;
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return;
    const f=new FormData(e.currentTarget);
    const body="Hello Pradeep,\n\n"+f.get("message")+"\n\nRegards,\n"+f.get("name");
    location.href="mailto:"+email+"?subject="+encodeURIComponent(f.get("topic"))+"&body="+encodeURIComponent(body);
  });
}
function showModal(title,html,button){
  if(!dialog.open){opener=button||document.activeElement;dialog.showModal();}
  modalTitle.textContent=title;modalContent.innerHTML=html;setImageFallback(modalContent);
  document.getElementById("close-dialog").focus();
}
const link=(url,label)=>safeUrl(url)?'<a class="btn secondary" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+" "+icon("external",16)+"</a>":"";
function showProject(id,button){const p=content.projects.find(x=>x.id===id);if(!p)return;gallery=null;showModal(p.title,'<span class="overline">'+esc(p.category)+" · "+esc(p.status)+'</span><h3 style="margin-top:9px">'+esc(p.summary)+'</h3><p>'+esc(p.detail)+'</p><p><strong>Technologies:</strong> '+esc(p.stack)+'</p><div class="modal-actions">'+link(p.demo,"Live website")+link(p.repo,"Source code")+'</div>',button);}
function showNote(id,button){const n=content.notes.find(x=>x.id===id);if(!n)return;gallery=null;showModal(n.title,'<span class="overline">'+esc(n.category)+'</span><p style="margin-top:12px">'+esc(n.summary)+'</p><p>'+esc(n.body)+'</p>',button);}
function normalizeTrips(raw){return (Array.isArray(raw)?raw:[]).slice(0,100).filter(x=>x&&typeof x==="object"&&typeof x.title==="string"&&x.title.trim()).map((x,i)=>({id:String(x.id||i),title:x.title.trim().slice(0,150),date:String(x.date||"").slice(0,80),location:String(x.location||"").slice(0,100),cover:safeUrl(typeof x.cover==="string"?x.cover:x.cover?.src),photos:(Array.isArray(x.photos)?x.photos:[]).filter(p=>p&&safeUrl(p.src||p.url)).slice(0,250).map(p=>({src:safeUrl(p.src||p.url),type:p.type==="video"?"video":"image",caption:typeof p.caption==="string"?p.caption.slice(0,1000):""}))}));}
function renderTravel(){
  const grid=document.getElementById("travel-grid"),status=document.getElementById("travel-status");if(!grid)return;
  status.textContent=tripList.length?tripList.length+" "+(tripList.length===1?"album":"albums"):"";
  grid.replaceChildren();if(!tripList.length){grid.innerHTML='<div class="empty">No travel albums available yet.</div>';return;}
  for(const [i,t] of tripList.entries()){
    const button=document.createElement("button");button.type="button";button.className="travel-card";button.dataset.travel=String(i);
    const cover=t.cover||t.photos.find(p=>p.type==="image")?.src;
    button.innerHTML='<span class="travel-cover">'+icon("image",28)+(cover?'<img src="'+esc(cover)+'" alt="'+esc(t.title)+'" width="640" height="360" loading="lazy" decoding="async">':"")+'</span><span class="travel-label"><strong>'+esc(t.title)+'</strong><small>'+esc([t.location,t.date].filter(Boolean).join(" · "))+(t.photos.length?" · "+t.photos.length+" media":" · No media yet")+'</small></span>';
    button.disabled=!t.photos.length;grid.appendChild(button);
  }setImageFallback(grid);
}
function drawGallery(button){if(!gallery||!gallery.photos.length)return;galleryIndex=(galleryIndex+gallery.photos.length)%gallery.photos.length;
  const item=gallery.photos[galleryIndex];if(!item)return;const media=item.type==="video"?'<video src="'+esc(item.src)+'" controls playsinline preload="metadata">Video playback is unavailable.</video>':'<img src="'+esc(item.src)+'" alt="'+esc(item.caption||gallery.title)+'" decoding="async">';
  showModal(gallery.title,'<div class="gallery-media">'+media+'</div><p class="gallery-caption">'+esc(item.caption)+'</p><div class="gallery-navigation"><button class="btn secondary" data-prev aria-label="Previous media">'+icon("left",18)+'</button><span class="small muted" aria-live="polite">'+(galleryIndex+1)+" / "+gallery.photos.length+'</span><button class="btn secondary" data-next aria-label="Next media">'+icon("chevron",18)+'</button></div>',button);
}
main.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.filter!==undefined)applyFilter(b.dataset.filter);else if(b.dataset.case)showProject(b.dataset.case,b);else if(b.dataset.note)showNote(b.dataset.note,b);else if(b.dataset.travel!==undefined){gallery=tripList[Number(b.dataset.travel)];galleryIndex=0;drawGallery(b)}});
dialog.addEventListener("click",e=>{const b=e.target.closest("button");if(b?.dataset.prev!==undefined){galleryIndex--;drawGallery()}else if(b?.dataset.next!==undefined){galleryIndex++;drawGallery()}else if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
document.getElementById("close-dialog").addEventListener("click",()=>dialog.close());
dialog.addEventListener("close",()=>{gallery=null;modalContent.replaceChildren();if(opener?.isConnected)opener.focus();});
dialog.addEventListener("keydown",e=>{if(!gallery)return;if(e.key==="ArrowLeft"){e.preventDefault();galleryIndex--;drawGallery()}if(e.key==="ArrowRight"){e.preventDefault();galleryIndex++;drawGallery()}});
let swipeStart=null;dialog.addEventListener("touchstart",e=>{if(gallery)swipeStart=e.changedTouches[0]?.clientX},{passive:true});dialog.addEventListener("touchend",e=>{if(!gallery||swipeStart===null)return;const dx=e.changedTouches[0].clientX-swipeStart;swipeStart=null;if(Math.abs(dx)>65){galleryIndex+=dx<0?1:-1;drawGallery()}},{passive:true});
applyFilter(filter);setImageFallback(main);bindEnquiry();
async function loadRemote(){
 const signal=AbortSignal.timeout(9000);
 const responses=await Promise.allSettled([api("/portfolio/content",{signal}),api("/travel/highlights",{signal})]);
 if(responses[0].status==="fulfilled"&&responses[0].value.content){render(responses[0].value.content)}
 if(responses[1].status==="fulfilled"){tripList=normalizeTrips(responses[1].value.highlights);renderTravel()}
 else {const status=document.getElementById("travel-status");status.textContent="";document.getElementById("travel-grid").innerHTML='<div class="empty">Travel gallery is temporarily unavailable. Please check back later.</div>';}
}
loadRemote();
window.addEventListener("hashchange",()=>{const id=location.hash.slice(1);const target=document.getElementById(id);if(target)target.scrollIntoView({block:"start"});});
