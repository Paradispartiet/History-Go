#!/usr/bin/env node
import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {isAbsolute,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {reviewWorklist,recordReview} from './review-fagverk-knowledge-extension.mjs';

// Local-only workbench. Self-reported reviewer identity is not authentication.
export async function startReviewServer(database,{port=0}={}){
 if(!isAbsolute(database))throw Error('Absolute database path required');
 reviewWorklist(database); // fail before listening on an invalid register
 const token=randomBytes(32).toString('hex');
 const template=readFileSync(new URL('../tools/fagverk-knowledge-review.html',import.meta.url),'utf8');
 const page=template.replace("connect-src 'none'","connect-src 'self'").replace('</head>','<meta name="review-session" content="'+token+'"></head>');
 let origin;
 const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','no-referrer');
  const json=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value))};
  if(req.headers.host!==new URL(origin).host)return json(403,{error:'Forbidden host'});
  if(req.method==='GET'&&req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(page)}
  if(req.url!=='/api/worklist'&&req.url!=='/api/reviews')return json(404,{error:'Not found'});
  if(req.headers['x-review-session']!==token)return json(403,{error:'Invalid session'});
  try{
   if(req.method==='GET'&&req.url==='/api/worklist')return json(200,reviewWorklist(database));
   if(req.method!=='POST'||req.url!=='/api/reviews')return json(405,{error:'Method not allowed'});
   if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return json(403,{error:'Invalid origin or content type'});
   if(Number(req.headers['content-length'])>65536){req.resume();return json(413,{error:'Decision too large'})}
   let size=0;const parts=[];
   for await(const chunk of req){size+=chunk.length;if(size<=65536)parts.push(chunk)}
   if(size>65536)return json(413,{error:'Decision too large'});
   let decision;try{decision=JSON.parse(Buffer.concat(parts).toString('utf8'))}catch{return json(400,{error:'Invalid JSON'})}
   try{
    const receipt=recordReview(database,decision);
    return json(200,{receipt,worklist:reviewWorklist(database)});
   }catch(e){return json(/stale editorial decision/i.test(e.message)?409:422,{error:'Decision rejected by register'})}
  }catch{return json(500,{error:'Register unavailable'})}
 });
 server.requestTimeout=10000;
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,'127.0.0.1',ok)});
 origin='http://127.0.0.1:'+server.address().port;
 return {server,origin};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const port=Number(process.argv[3]||8787);
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid port');
  const {origin}=await startReviewServer(process.argv[2],{port});
  console.log('Local editorial register: '+origin);
 }catch(e){console.error(e.message);process.exitCode=1}
}
