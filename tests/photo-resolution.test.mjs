import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const source=readFileSync(new URL("../src/main.mjs",import.meta.url),"utf8");
const code=source.slice(source.indexOf("function mountPhotoResolution("),source.indexOf("function mountDriveMedia("));
const optimizedUrl="https://cdn.example/photo.webp",originalUrl="https://www.googleapis.com/drive/v3/files/abcdefghijkl?alt=media";
const ref={view:"https://drive.google.com/file/d/abcdefghijkl/view"};
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.listeners=new Map();this.hidden=false;this.isConnected=true;this.disabled=false}
 append(...nodes){for(const n of nodes)this.children.push(n)}
 replaceChildren(...nodes){this.children=nodes}
 setAttribute(name,value){this[name]=value}
 removeAttribute(name){delete this[name]}
 addEventListener(name,fn){this.listeners.set(name,fn)}
 removeEventListener(name,fn){if(this.listeners.get(name)===fn)this.listeners.delete(name)}
 fire(name){if(!this.disabled)this.listeners.get(name)?.()}
 cloneNode(){const node=new Element(this.tag);node.src=this.src;return node}
}
function setup(request={url:originalUrl}){
 const images=[],timers=new Map();let seq=0;
 class Image extends Element{constructor(){super("img");this.naturalWidth=0;images.push(this)}}
 const context=vm.createContext({document:{createElement:tag=>new Element(tag)},Image,driveMediaRequest:()=>request,browserDriveKey:"example",gallery:{title:"Album"},setTimeout:(fn,ms)=>{timers.set(++seq,{fn,ms});return seq},clearTimeout:id=>timers.delete(id)});
 vm.runInContext(code,context);
 const stage=new Element("stage"),optimized=new Element("img");optimized.src=optimizedUrl;
 const clean=context.mountPhotoResolution(stage,{src:ref.view},ref,optimized);
 const [photo,actions]=stage.children,[note,buttons]=actions.children,[full,view]=buttons.children;
 return {stage,photo,note,full,view,images,timers,clean,timeout(){const entry=[...timers.values()].find(t=>t.ms===12000);assert.ok(entry);entry.fn()}};
}
function assertFallback(x){assert.equal(x.stage.children[0],x.photo);assert.equal(x.photo.src,optimizedUrl);assert.equal(x.full.textContent,"Retry original");assert.equal(x.full.disabled,false);assert.equal(x.view.href,ref.view);assert.equal(x.view.hidden,false);assert.equal(x.note.hidden,false);}
test("optimized photo loads immediately without requesting Drive",()=>{const x=setup();assert.equal(x.photo.src,optimizedUrl);assert.equal(x.images.length,0);assert.equal(x.view.hidden,true);x.clean()});
test("original error leaves optimized photo and offers retry and Drive link",()=>{const x=setup();x.full.fire("click");assert.equal(x.photo.src,optimizedUrl);assert.equal(x.full.disabled,true);x.images[0].onerror();assertFallback(x);assert.equal(x.timers.size,0);x.clean()});
test("slow original times out without blanking optimized photo",()=>{const x=setup();x.full.fire("click");x.timeout();assertFallback(x);assert.equal(x.images[0].src,undefined);x.clean()});
test("missing direct media request uses original link without removing preview",()=>{const x=setup(null);x.full.fire("click");assertFallback(x);assert.equal(x.images.length,0);x.clean()});
test("retry after failure succeeds and visitor can restore optimized view",()=>{const x=setup();x.full.fire("click");x.images[0].onerror();x.full.fire("click");const retry=x.images[1];retry.naturalWidth=2400;retry.onload();assert.equal(x.stage.children[0],retry);assert.equal(retry.src,originalUrl);assert.equal(x.photo.src,optimizedUrl);assert.equal(x.full.textContent,"Optimized view");x.full.fire("click");assert.equal(x.stage.children[0],x.photo);assert.equal(x.photo.src,optimizedUrl);assert.equal(x.full.textContent,"Full resolution");assert.equal(x.view.hidden,true);x.clean()});
test("navigation cancels in-flight full resolution and ignores late events",()=>{const x=setup();x.full.fire("click");const late=x.images[0].onload;x.clean();x.images[0].naturalWidth=2000;late();assert.equal(x.photo.src,optimizedUrl);assert.equal(x.timers.size,0);assert.equal(x.images[0].src,undefined)});
