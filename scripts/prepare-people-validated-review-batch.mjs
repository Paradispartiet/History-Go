import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';

const batch=process.argv[2];
if(!['001','003','004','005','006','007','008'].includes(batch)) throw new Error('Explicit batch required');
const expected={ '001':61, '003':29, '004':69, '005':41, '006':41, '007':47, '008':12 }[batch];
const root='tmp/people-candidate-input/'+batch;
const out='tmp/people-review-output/'+batch;
const registry=JSON.parse(await fs.readFile(path.join(root,'data/people/people_image_candidates.json'),'utf8'));
const report=JSON.parse(await fs.readFile(path.join(root,'reports/people-image-quality-ranking/verification.json'),'utf8'));
const ids=new Set(report.selectedPeople);
const ranked=registry.filter(c=>ids.has(c.personId)&&c.approved===false&&c.quality?.analysisStatus==='complete').sort((a,b)=>(a.rank-b.rank)||a.candidateId.localeCompare(b.candidateId));
const first=new Map();
for(const c of ranked)if(!first.has(c.personId))first.set(c.personId,c);
const top=[...first.values()].sort((a,b)=>a.personName.localeCompare(b.personName,'nb'));
if(ids.size!==(batch==='008'?36:100)||top.length!==expected||new Set(top.map(c=>c.personId)).size!==expected)throw new Error('Unexpected candidate scope');
if(top.some(c=>c.approved!==false||c.quality?.analysisStatus!=='complete'))throw new Error('Unexpected approval or analysis state');
await fs.mkdir(path.join(out,'webp'), {recursive:true});
const results = [];
const delay = ms => new Promise(resolve => setTimeout(resolve,ms));
const safeUrl = input => {
  const u = new URL(input);
  if(u.protocol !== 'https:' || u.hostname !== 'upload.wikimedia.org' || u.username || u.password || u.port)
    throw new Error('Unexpected image host');
  return u;
};
async function download(input) {
  let last;
  for(let attempt=0; attempt<3; attempt++) {
    try {
      const url = safeUrl(input);
      const response = await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000),
        headers:{'User-Agent':'HistoryGoPortraitReview/1.0 (https://github.com/Paradispartiet/History-Go)'}});
      if(response.status===429 || response.status===503){
        const retry=response.headers.get('retry-after');
        const seconds=retry && /^\d+$/.test(retry) ? Number(retry) : retry ? Math.max(0,(Date.parse(retry)-Date.now())/1000) : 60;
        const wait=Math.max(60,Number.isFinite(seconds)?seconds:60);
        if(wait>300){const e=new Error('Server requested longer cooldown; defer this image');e.defer=true;throw e;}
        await delay(wait*1000);
        throw new Error('HTTP '+response.status);
      }
      if(!response.ok) throw new Error('HTTP '+response.status);
      const max=40*1024*1024;
      if(Number(response.headers.get('content-length'))>max) throw new Error('Image exceeds byte limit');
      const reader=response.body.getReader(), chunks=[]; let size=0;
      for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;
        if(size>max){await reader.cancel();throw new Error('Image exceeds byte limit');}chunks.push(Buffer.from(value));}
      return Buffer.concat(chunks);
    } catch(e){if(e.defer)throw e;last=e;await delay(5000*(attempt+1));}
  }
  throw last;
}
const sha = b=>crypto.createHash('sha256').update(b).digest('hex');
for(const c of top) {
  const row={personId:c.personId,personName:c.personName,candidateId:c.candidateId,wikidataId:c.wikidataId,
    sourcePage:c.commonsPage,sourceUrl:c.originalImageUrl,creator:c.creator,credit:c.credit,license:c.license,
    licenseUrl:c.licenseUrl,identity:c.identity,quality:c.quality,rank:c.rank,
    visuallyApproved:false,rightsApproved:false,runtimeRegistered:false};
  try {
    if(!/^[a-z0-9_]+$/.test(c.personId)) throw new Error('Unsafe person ID');
    if(!row.creator||!row.credit||!row.license||!row.licenseUrl||!row.sourcePage)throw new Error('Missing source metadata');
    const original=await download(c.originalImageUrl);
    const image=sharp(original,{animated:false,pages:1,limitInputPixels:100000000,failOn:'error'});
    const info=await image.metadata();
    const {data,info:result}=await image.rotate().resize({width:1024,height:1536,fit:'inside',withoutEnlargement:true}).webp({quality:94}).toBuffer({resolveWithObject:true});
    const file='webp/'+c.personId+'.webp';
    await fs.writeFile(path.join(out,file),data);
    row.file=file;row.sha256=sha(data);row.originalSha256=sha(original);
    row.originalDimensions=[info.width,info.height];row.dimensions=[result.width,result.height];
    row.modification='EXIF orientation, proportional downscale only, WebP conversion; no face crop';
    row.status='preview_ready';
  } catch(e){row.status='failed';row.error=String(e.message||e);}
  results.push(row);
  console.log(row.personId,row.status,row.error||'');
  await delay(5000);
}
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const cols=5,perSheet=15,w=230,h=310;
for(let offset=0;offset<results.length;offset+=perSheet){
  const rows=results.slice(offset,offset+perSheet), height=Math.ceil(rows.length/cols)*h;
  const composite=[];
  for(const [i,r] of rows.entries()){
    const x=(i%cols)*w,y=Math.floor(i/cols)*h;
    if(r.file){
      const thumb=await sharp(path.join(out,r.file)).resize({width:210,height:245,fit:'contain',background:'#f3f3f3',withoutEnlargement:true}).extend({top:0,bottom:0,left:0,right:0,background:'#f3f3f3'}).png().toBuffer();
      const meta=await sharp(thumb).metadata();
      composite.push({input:thumb,left:x+Math.floor((w-meta.width)/2),top:y+5});
    }
    const label=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="230" height="56"><rect width="230" height="56" fill="white"/><text x="8" y="16" font-size="13" font-family="sans-serif">'+esc(r.personName.slice(0,31))+'</text><text x="8" y="33" font-size="11" font-family="sans-serif">'+esc(r.status+' / '+r.identity.status)+'</text><text x="8" y="48" font-size="10" font-family="sans-serif">NOT APPROVED</text></svg>');
    composite.push({input:label,left:x,top:y+254});
  }
  await sharp({create:{width:cols*w,height,channels:3,background:'#ffffff'}}).composite(composite).png().toFile(path.join(out,'review-sheet-'+String(offset/perSheet+1).padStart(2,'0')+'.png'));
}
const summary={batch,requested:ids.size,selected:top.length,ready:results.filter(r=>r.file).length,failed:results.filter(r=>!r.file).length,
  peopleWithoutCandidate:report.selectedPeople.filter(id=>!top.some(c=>c.personId===id)),
  allUnapproved:results.every(r=>!r.visuallyApproved&&!r.rightsApproved&&!r.runtimeRegistered),results};
await fs.writeFile(path.join(out,'review.json'),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify({...summary,results:undefined}));
if(summary.ready===0||!summary.allUnapproved)process.exitCode=1;
