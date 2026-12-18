import http from "node:http";import {readFile,stat} from "node:fs/promises";import {resolve,extname,sep} from "node:path";
const demo=process.argv.includes("--demo");
const handleDemo=demo?(await import("./demo-server.mjs")).handleDemo:null;
const port=Number(process.env.PORT)||4173;
const root=resolve(demo?"dist-demo":"dist"), types={".html":"text/html; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".webp":"image/webp",".jpeg":"image/jpeg",".ico":"image/x-icon",".xml":"application/xml",".txt":"text/plain",".ttf":"font/ttf",".jpg":"image/jpeg",".png":"image/png"};
http.createServer(async(req,res)=>{try{
 const path=decodeURIComponent(new URL(req.url,"http://localhost").pathname);
 if(demo&&(path.startsWith("/__demo/")||path.startsWith("/images/demo/"))&&await handleDemo(req,res,path,port))return;
 let file=resolve(root,"."+path);if(file!==root&&!file.startsWith(root+sep)){res.writeHead(403);return res.end("Forbidden")};
 if((await stat(file)).isDirectory())file=resolve(file,"index.html");
 const data=await readFile(file);res.writeHead(200,{"content-type":types[extname(file)]||"application/octet-stream","x-content-type-options":"nosniff"});res.end(data)
}catch{res.writeHead(404,{"content-type":"text/plain"});res.end("Not found")}}).listen(port,"127.0.0.1",()=>console.log((demo?"LOCAL DEMO (no Supabase connection)":"Portfolio preview")+": http://127.0.0.1:"+port+"\nOwner dashboard: http://127.0.0.1:"+port+"/admin.html"));
