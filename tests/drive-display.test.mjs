import {test} from "node:test";
import assert from "node:assert/strict";
import {driveBrowserKey,driveMediaRequest,driveThumbnailUrl} from "../src/drive-media.mjs";
const key="AIza"+"x".repeat(35),id="abcdefghijklmnopqrst";
const file="https://drive.google.com/file/d/"+id+"/view";
test("browser key exposes only validated Google API key format",()=>{
 assert.equal(driveBrowserKey(" "+key+" "),key);
 assert.equal(driveBrowserKey("GOCSPX-example"),"");
 assert.equal(driveBrowserKey(undefined),"");
});
test("direct media URL uses fixed Drive endpoint",()=>{
 const req=driveMediaRequest(file,key);
 const url=new URL(req.url);
 assert.equal(url.origin,"https://www.googleapis.com");
 assert.equal(url.pathname,"/drive/v3/files/"+id);
 assert.equal(url.searchParams.get("alt"),"media");
 assert.equal(url.searchParams.get("key"),key);
 assert.deepEqual(req.headers,{});
 assert.equal(driveMediaRequest("https://evil.test/file/d/"+id,key),null);
});
test("resource key metadata uses the documented header; no raw media URL without header",()=>{
 const value=file+"?resourcekey=0-test";
 assert.equal(driveMediaRequest(value,key),null);
 const req=driveMediaRequest(value,key,true);
 assert.equal(new URL(req.url).searchParams.get("fields"),"thumbnailLink,size");
 assert.equal(req.headers["X-Goog-Drive-Resource-Keys"],id+"/0-test");
});
test("thumbnail URLs are limited to HTTPS Googleusercontent",()=>{
 assert.ok(driveThumbnailUrl("https://lh3.googleusercontent.com/example"));
 assert.equal(driveThumbnailUrl("https://lh3.googleusercontent.com.evil.test/example"),"");
 assert.equal(driveThumbnailUrl("http://lh3.googleusercontent.com/example"),"");
 assert.equal(driveThumbnailUrl("javascript:alert(1)"),"");
});
