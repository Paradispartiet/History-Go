import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const pages=["index.html","login.html","profile.html","knowledge.html","knowledge_by.html",
 "knowledge-profile.html","fagverk.html","fagverk-forside.html","fagverk-sted.html",
 "emner.html","merke.html","notater.html","sprakatlas.html","finn-fauna.html","finn-flora.html"];
const icons=[
 ["icon","32x32","bilder/historygo-favicon-32.png",32],
 ["icon","64x64","bilder/historygo-favicon-64.png",64],
 ["apple-touch-icon","180x180","bilder/historygo-apple-touch-icon.png",180]
];
for(const [rel,sizes,href,n] of icons)test(`History Go icon ${sizes} is a real local PNG`,()=>{
 const data=fs.readFileSync(href);
 assert.equal(data.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
 assert.equal(data.readUInt32BE(16),n);assert.equal(data.readUInt32BE(20),n);
 assert.equal(data[25],6,"preserve the transparent round logo");
 assert.ok(data.length<100000,"optimized favicon must not fetch the full original");
});
for(const page of pages)test(`${page} uses the same History Go browser identity`,()=>{
 const source=fs.readFileSync(page,"utf8");
 const head=source.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];
 assert.ok(head);
 const links=[...head.matchAll(/<link\b[^>]*>/gi)].map(m=>m[0]);
 for(const [rel,sizes,href] of icons){
  assert.equal(links.filter(l=>l.includes(`rel="${rel}"`)&&l.includes(`href="${href}"`)&&l.includes(`sizes="${sizes}"`)).length,1);
  assert.ok(fs.existsSync(path.resolve(path.dirname(page),href)));
 }
});
