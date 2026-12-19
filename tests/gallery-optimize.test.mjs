import {test} from "node:test";
import assert from "node:assert/strict";
import {scaledDimensions,PREVIEW_BYTES,THUMB_BYTES} from "../src/gallery-optimize.mjs";
test("preview resize preserves portrait and landscape aspect ratios and never upscales",()=>{
 assert.deepEqual(scaledDimensions(4608,3456,1600),{width:1600,height:1200});
 assert.deepEqual(scaledDimensions(1080,1920,1600),{width:900,height:1600});
 assert.deepEqual(scaledDimensions(160,120,256),{width:160,height:120});
 assert.throws(()=>scaledDimensions(0,800,1600));
});
test("preview and thumbnail have small strict byte budgets",()=>{
 assert.equal(PREVIEW_BYTES,260*1024);
 assert.equal(THUMB_BYTES,30*1024);
 assert.ok((PREVIEW_BYTES+THUMB_BYTES)*18<6*1024*1024);
});
