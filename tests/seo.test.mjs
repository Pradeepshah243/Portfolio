import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonical,title,description,portrait,schema,seoHead,robotsTxt,sitemapXml} from "../scripts/seo.mjs";
import {defaults} from "../src/content.mjs";

test("search identity connects website, personal profile and verified public social links",()=>{
  const [site,page]=schema["@graph"];
  assert.equal(site["@type"],"WebSite");
  assert.equal(page["@type"],"ProfilePage");
  assert.equal(site.url,canonical);
  assert.equal(page.url,canonical);
  assert.equal(page.isPartOf["@id"],site["@id"]);
  assert.equal(page.mainEntity["@type"],"Person");
  assert.equal(page.mainEntity.name,"Pradeep Kumar Raut");
  assert.equal(page.mainEntity.alternateName,"Pradeep Raut");
  assert.equal(page.mainEntity["@id"],site.publisher["@id"]);
  assert.deepEqual(page.mainEntity.sameAs,defaults.socials.map(x=>x.url));
  assert.equal(page.mainEntity.image,portrait);
  assert.ok(page.mainEntity.worksFor.url.startsWith("https://"));
});
test("search and social metadata share the canonical identity, with valid JSON-LD",()=>{
  assert.match(title,/^Pradeep Kumar Raut/);
  assert.match(description,/Pradeep Raut/);
  assert.match(description,/Janakpurdham, Nepal/);
  assert.match(seoHead,/rel="canonical" href="https:\/\/www\.rautpradeep\.com\.np\/"/);
  assert.match(seoHead,/max-image-preview:large/);
  assert.doesNotMatch(seoHead,/noindex/);
  assert.deepEqual(JSON.parse(seoHead.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1]),schema);
});
test("sitemap contains only the public canonical homepage and portrait",()=>{
  assert.equal((sitemapXml.match(/<url>/g)||[]).length,1);
  assert.ok(sitemapXml.includes('<loc>'+canonical+'</loc>'));
  assert.ok(sitemapXml.includes('<image:loc>'+portrait+'</image:loc>'));
  assert.doesNotMatch(sitemapXml,/admin|netlify/);
  assert.ok(robotsTxt.includes('Sitemap: '+canonical+'sitemap.xml'));
  assert.doesNotMatch(robotsTxt,/Disallow: \/admin/);
});
test("owner, demo and not-found pages retain noindex",()=>{
  const build=readFileSync(new URL("../scripts/build.mjs",import.meta.url),"utf8");
  const headers=readFileSync(new URL("../public/_headers",import.meta.url),"utf8");
  assert.match(build,/name="robots" content="noindex,nofollow"/);
  assert.match(build,/replace\("max-image-preview:large","noindex,nofollow"\)/);
  assert.match(build,/name="robots" content="noindex,follow"/);
  assert.match(headers,/\/admin\n[^]*?X-Robots-Tag: noindex, nofollow/);
});
