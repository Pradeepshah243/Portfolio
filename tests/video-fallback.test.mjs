import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

// Exercise the actual gallery mounting functions with simulated DOM and timers,
// including native failure, stalled first playback and switching albums.
const source=readFileSync(new URL("../src/main.mjs",import.meta.url),"utf8");
const code=source.slice(source.indexOf("function drivePreview("),source.indexOf("// Metadata and decoded"))+
 source.slice(source.indexOf("function mountDriveMedia("),source.indexOf("async function mountDriveThumb("));
const ref={preview:"https://drive.google.com/file/d/exampledriveid/preview",view:"https://drive.google.com/file/d/exampledriveid/view"};
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.listeners=new Map();this.classList={add(){},remove(){}};this.isConnected=true;this.paused=false;}
 append(...children){for(const node of children){node.parent=this;this.children.push(node)}}
 replaceChildren(...children){for(const node of [...this.children])node.remove();this.append(...children)}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(el=>el!==this);this.parent=null;}
 setAttribute(name,value){this[name]=value}
 getAttribute(name){return this[name]??null}
 removeAttribute(name){delete this[name]}
 addEventListener(name,fn){this.listeners.set(name,fn)}
 removeEventListener(name,fn){if(this.listeners.get(name)===fn)this.listeners.delete(name)}
 fire(name){this.listeners.get(name)?.()}
 load(){this.fire("error")}
}
function setup({key="test",request={url:"https://www.googleapis.com/video"}}={}){
 const timers=new Map();let seq=0;
 const context=vm.createContext({
  browserDriveKey:key,driveMediaRequest:()=>request,
  document:{createElement:tag=>new Element(tag)},
  warmThumbnail:()=>Promise.resolve(null),warmOptimizedPreview:()=>Promise.resolve(null),
  warmNextPhoto(){},warmTimer:null,warmOriginal:null,cancelWarmOriginal(){},
  gallery:{title:"Test album"},
  setTimeout:(fn,ms)=>{const id=++seq;timers.set(id,{fn,ms});return id},
  clearTimeout:id=>timers.delete(id)
 });
 vm.runInContext(code,context);
 const stage=new Element("stage");
 const clean=context.mountDriveMedia(stage,{src:ref.view,type:"video",caption:""},ref);
 return {stage,clean,timers,video:stage.children.find(el=>el.tag==="video"),
  trigger(ms){const entry=[...timers].find(([,value])=>value.ms===ms);assert.ok(entry,"expected timer "+ms);timers.delete(entry[0]);entry[1].fn()}
 };
}
function assertPreview(stage){assert.equal(stage.children.filter(el=>el.tag==="iframe").length,1);assert.equal(stage.children.find(el=>el.tag==="iframe").src,ref.preview);assert.equal(stage.children.find(el=>el.tag==="a").href,ref.view);assert.equal(stage.children.some(el=>el.tag==="video"),false)}
test("native video error switches automatically to canonical Drive player",()=>{
 const x=setup();x.video.fire("error");assertPreview(x.stage);x.clean();assert.equal(x.stage.children.length,0);
});
test("native startup timeout switches to Drive player after seven seconds",()=>{
 const x=setup();x.trigger(7000);assertPreview(x.stage);x.clean();
});
test("unavailable direct media request uses Drive player without delay",()=>{
 for(const opts of [{key:""},{request:null}]){const x=setup(opts);assertPreview(x.stage);x.clean();}
});
test("metadata succeeds but playback fails: automatically switch to Drive",()=>{
 const x=setup();x.video.fire("loadedmetadata");assert.equal(x.video.hidden,false);x.video.fire("play");x.trigger(12000);assertPreview(x.stage);x.clean();
});
test("successful playback is not interrupted; closing cancels timers",()=>{
 const x=setup();x.video.fire("loadedmetadata");x.video.fire("play");x.video.fire("playing");assert.equal(x.timers.size,0);assert.equal(x.stage.children.includes(x.video),true);x.clean();assert.equal(x.timers.size,0);assert.equal(x.stage.children.length,0);
});
test("navigation before loading cancels native requests and fallback",()=>{
 const x=setup();x.clean();assert.equal(x.timers.size,0);x.video.fire("error");assert.equal(x.stage.children.some(el=>el.tag==="iframe"),false);
});
