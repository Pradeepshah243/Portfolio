import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {defaults,normalizeContent} from "../src/content.mjs";
import {renderSite,renderFooter,renderSpotlight} from "../src/render.mjs";
test("approved editorial layout retains every project and circular travel container",()=>{
 const html=renderSite(normalizeContent(defaults));
 assert.match(html,/class="edition-wrap edition-hero"/);
 assert.match(html,/class="photo-toggle" aria-pressed="false"/);
 assert.match(html,/id="projectSpotlight"/);
 assert.equal((html.match(/data-select-project=/g)||[]).length,14);
 assert.match(html,/Travel Highlights/);assert.match(html,/id="travel-grid" class="album-grid"/);
 assert.match(renderFooter(normalizeContent(defaults)),/href="\/admin.html"/);
});
test("spotlight escapes text and empty state is safe",()=>{
 assert.match(renderSpotlight(null),/No projects/);
 const p=normalizeContent({...defaults,projects:[{id:"unsafe",title:"<img src=x>",category:"Unknown",summary:"<b>summary</b>"}]}).projects[0];
 const html=renderSpotlight(p);
 assert.doesNotMatch(html,/<img src=x>/);assert.match(html,/&lt;img src=x&gt;/);
});
test("real and local auth clients remain separate; owner guard is still present",()=>{
 const real=readFileSync(new URL("../src/api.mjs",import.meta.url),"utf8");
 const demo=readFileSync(new URL("../src/demo-api.mjs",import.meta.url),"utf8");
 const guard=readFileSync(new URL("../src/supabase/functions/server/index.tsx",import.meta.url),"utf8");
 assert.match(real,/auth\/v1\/token/);
 assert.doesNotMatch(real,/local-demo-only/);
 assert.match(demo,/local-demo-only/);
 assert.match(guard,/authClient\.auth\.getUser\(token\)/);
 assert.match(guard,/ownerIds\.has\(result\.data\.user\.id\)/);
});

test("public and owner pages share refreshed V5 browser branding",()=>{
 const build=readFileSync(new URL("../scripts/build.mjs",import.meta.url),"utf8");
 assert.match(build,/favicon-v5\.ico/);
 assert.match(build,/favicon-v5\.png/);
 assert.match(build,/apple-touch-icon-v5\.png/);
 assert.doesNotMatch(build,/>PR<span>/);
 assert.match(build,/class="edition-brand admin-brand"/);
 const png=readFileSync(new URL("../public/images/misc/favicon-v5.png",import.meta.url));
 const ico=readFileSync(new URL("../public/images/misc/favicon-v5.ico",import.meta.url));
 assert.equal(png.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
 assert.equal(ico.subarray(0,4).toString("hex"),"00000100");
 assert.deepEqual(readFileSync(new URL("../public/favicon.ico",import.meta.url)),ico);
 assert.deepEqual(readFileSync(new URL("../public/images/misc/favicon.ico",import.meta.url)),ico);
});
