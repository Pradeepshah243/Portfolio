import {mkdir,cp,writeFile,rm,readFile} from "node:fs/promises";
import {defaults,normalizeContent} from "../src/content.mjs";
import {renderSite,renderFooter,esc,icon} from "../src/render.mjs";
const d=normalizeContent(defaults);
import {seoHead,robotsTxt,sitemapXml} from "./seo.mjs";
const nav=[["projects","Work"],["about","About"],["experience","Journey"],["journal","Journal"],["travel","Travel"]];
const navlinks=nav.map(([id,title])=>'<a href="#'+id+'">'+title+'</a>').join("");
const baseHead='<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#f5f2eb"><link rel="icon" type="image/x-icon" sizes="16x16 32x32 48x48" href="/images/misc/favicon-v5.ico"><link rel="icon" type="image/png" sizes="64x64" href="/images/misc/favicon-v5.png"><link rel="apple-touch-icon" sizes="180x180" href="/images/misc/apple-touch-icon-v5.png"><link rel="stylesheet" href="/src/style.css">';
const publicHtml=`<!doctype html><html lang="en" data-theme="light"><head>${baseHead}
${seoHead}</head><body>
<a class="skip" href="#main">Skip to content</a><header class="edition-nav"><div class="edition-wrap nav-content"><a href="#home" class="edition-brand" aria-label="Pradeep Raut homepage"><span class="edition-mark">pr<span>.</span></span><span><span id="brand-name">${esc(d.profile.name)}</span><small>Personal portfolio</small></span></a><nav id="public-nav" class="nav" aria-label="Main navigation">${navlinks}</nav><div class="edition-links"><a class="edition-contact" href="#contact">Get in touch ${icon("arrow",17)}</a><button class="mobile-menu" id="menu-toggle" aria-label="Open navigation" aria-expanded="false" aria-controls="public-nav">${icon("menu",20)}</button></div></div></header><main id="main" tabindex="-1">${renderSite(d)}</main><footer id="contact" class="edition-footer"><div id="footer">${renderFooter(d)}</div></footer><dialog id="detail-dialog" aria-labelledby="dialog-title"><div class="modal-header"><h2 id="dialog-title">Details</h2><button class="icon-btn" id="close-dialog" aria-label="Close dialog">${icon("close",20)}</button></div><div class="modal-content" id="dialog-content"></div></dialog><script type="module" src="/src/main.mjs"></script></body></html>`;
const adminHtml=`<!doctype html><html lang="en" data-theme="light"><head>${baseHead}<meta name="robots" content="noindex,nofollow"><title>Owner Dashboard | Pradeep Raut</title></head><body><header class="site-header"><div class="wrap header-inner"><a class="edition-brand admin-brand" href="/" aria-label="Back to website"><span class="edition-mark">pr<span>.</span></span><span>Owner dashboard</span></a><a href="/" class="btn secondary small">Back to site</a></div></header><main class="wrap admin-page" id="admin"><div class="admin-card admin-login"><h2>Owner sign in</h2><p>Sign in using your authorized Supabase account.</p><form id="login-form"><label for="email">Email address</label><input type="email" id="email" name="email" autocomplete="username" required><label for="password">Password</label><input type="password" id="password" name="password" autocomplete="current-password" required><button class="btn primary" type="submit">Sign in</button><div id="login-status" role="status" aria-live="polite"></div></form></div></main><script type="module" src="/src/admin.mjs"></script></body></html>`;
const demo=process.argv.includes("--demo");
const target=demo?"dist-demo":"dist";
const demoBanner='<div class="local-demo-banner" role="status"><strong>LOCAL DEMO MODE</strong> · Edits stay on this computer. Production website and Supabase are not connected. <a href="/admin.html">Demo dashboard</a></div>';
const demoLogin=`<div class="admin-card admin-login"><p class="kicker">Local preview</p><h2>Explore the owner dashboard</h2><p>No email or password required. All changes are saved to your local demo only.</p><form id="login-form"><input type="hidden" name="email" value="demo@example.invalid"><input type="password" name="password" value="local-demo" hidden><button class="btn primary" type="submit">Open Demo Dashboard ${icon("arrow")}</button><div id="login-status" role="status" aria-live="polite"></div></form></div>`;
await rm(target,{recursive:true,force:true});
await mkdir(target+"/src",{recursive:true});
await cp("public",target,{recursive:true,filter:p=>!p.endsWith(".md")&&!p.endsWith("/about.jpeg")});
for(const f of ["main.mjs","render.mjs","content.mjs","admin.mjs","travel-upload.mjs","gallery-optimize.mjs","drive-client.mjs","drive-media.mjs","drive-oauth.mjs","style.css"])await cp("src/"+f,target+"/src/"+f);
if(demo){
  await cp("src/demo-api.mjs",target+"/src/api.mjs");
  const source=await readFile("src/content.mjs","utf8");
  await writeFile(target+"/src/content.mjs",source.replace('  if(local &&','  if(/^\\/images\\/demo\\/[a-f0-9-]+\\.(jpg|png|webp|mp4|webm)$/.test(URLValue))return true;\n  if(local &&'));
  const admin=await readFile("src/admin.mjs","utf8");
  await writeFile(target+"/src/admin.mjs",admin.replaceAll("Portfolio dashboard","Local demo dashboard").replaceAll("Publish changes","Publish to local preview").replaceAll("Publish your current portfolio draft to the public website?","Publish changes to the local website preview?").replaceAll("Published successfully. Visitors will see these changes on refresh.","Local preview updated. Refresh the local homepage to see your changes.").replaceAll("Signed in. Edits are private until published.","Local demo ready. Nothing is sent to Supabase.").replaceAll("Uploading public image…","Saving image locally…").replaceAll("Sign out","Exit demo"));
  const css=await readFile("src/style.css","utf8");
  await writeFile(target+"/src/style.css",css+'\n.local-demo-banner{background:#dce9fb;color:#173658;text-align:center;font-size:.8rem;padding:8px 16px;line-height:1.4}.local-demo-banner a{text-decoration:underline;color:#153b78;margin-left:8px}.admin-login input[hidden]{display:none!important}\n');
}else{
  await cp("src/api.mjs",target+"/src/api.mjs");await cp("src/config.mjs",target+"/src/config.mjs");
}
const page=demo?publicHtml.replace("<body>","<body>"+demoBanner).replace("<title>","<title>Local Preview · ").replace("max-image-preview:large","noindex,nofollow"):publicHtml;
const adminPage=demo?adminHtml.replace("<body>","<body>"+demoBanner).replace(/<div class="admin-card admin-login">.*?<\/form><\/div>/s,demoLogin):adminHtml;
await writeFile(target+"/index.html",page);
await writeFile(target+"/admin.html",adminPage);await mkdir(target+"/admin",{recursive:true});await writeFile(target+"/admin/index.html",adminPage);
const notFoundHtml=`<!doctype html><html lang="en" data-theme="light"><head>${baseHead}<meta name="robots" content="noindex,follow"><title>Page not found | Pradeep Kumar Raut</title></head><body><main class="edition-wrap" style="padding:4rem 0"><h1>Page not found.</h1><p>The page you are looking for is not available.</p><a class="btn secondary" href="/">Back to portfolio</a></main></body></html>`;
await writeFile(target+"/404.html",notFoundHtml);
await writeFile(target+"/robots.txt",demo?"User-agent: *\nDisallow: /\n":robotsTxt);
if(!demo){await writeFile(target+"/sitemap.xml",sitemapXml);await writeFile(target+"/CNAME","www.rautpradeep.com.np\n");await writeFile(target+"/.nojekyll","");}
console.log("Built "+(demo?"local-only demo":"production portfolio")+" in "+target+"/");
