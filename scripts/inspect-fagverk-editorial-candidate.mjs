#!/usr/bin/env node
import {createHash} from 'node:crypto';
import {readFileSync,realpathSync,statSync} from 'node:fs';
import {resolve,dirname,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const blob=bytes=>createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0')).update(bytes).digest('hex');
const str=(v,n=4000)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
const key=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(v);
const normal=s=>s.normalize('NFKC').trim().toLocaleLowerCase('nb').replace(/\s+/g,' ');
const list=(v,min,max)=>Array.isArray(v)&&v.length>=min&&v.length<=max;
const fields=(o,required,optional=[])=>o&&typeof o==='object'&&!Array.isArray(o)&&required.every(k=>Object.hasOwn(o,k))&&Object.keys(o).every(k=>required.includes(k)||optional.includes(k));
const uniq=v=>new Set(v).size===v.length;
const validRefs=(v,ids)=>list(v,1,30)&&uniq(v)&&v.every(id=>ids.has(id));
function targetBytes(root,b){
 assert(fields(b,['commit','chapter','section','path','blob'])&&/^[a-f0-9]{40}$/.test(b.commit)&&/^[a-f0-9]{40}$/.test(b.blob)&&key(b.chapter)&&key(b.section),'Invalid base identity');
 assert(typeof b.path==='string'&&/^data\/fagverk\/[a-z0-9_-]+\/[a-z0-9_-]+\/[a-z0-9_-]+\.json$/.test(b.path)&&b.path.split('/')[3]===b.chapter,'Unsupported target path');
 const realRoot=realpathSync(root),absolute=realpathSync(resolve(realRoot,b.path)),rel=relative(realRoot,absolute);
 assert(rel===b.path&&!isAbsolute(rel),'Target path escapes repository or is an alias');
 const st=statSync(absolute);assert(st.isFile()&&st.size<=2*1024*1024,'Invalid target file');
 return readFileSync(absolute);
}
function https(s){
 try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&!!u.hostname&&s.length<=2048;}catch{return false}
}
export function inspectEditorialCandidate(bytes,{root=ROOT}={}){
 assert(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=2*1024*1024,'Bounded candidate bytes required');
 const x=JSON.parse(bytes.toString('utf8'));
 assert(fields(x,['schema','status','publicationAllowed','runtimeAllowed','canonicalWrites','base','title','sources','claims','article','terms','quiz','scenarios','limitations','summary'],['sourceReview']),'Invalid candidate envelope');
 assert(x.schema==='hg-fagverk-editorial-candidate-v1'&&x.status==='awaiting-independent-review'&&x.publicationAllowed===false&&x.runtimeAllowed===false&&x.canonicalWrites===0,'Review-only candidate required');
 assert(str(x.title,160)&&list(x.sources,1,100)&&list(x.claims,1,200)&&list(x.article,1,100)&&list(x.terms,0,100)&&list(x.quiz,0,100)&&list(x.scenarios,0,100)&&list(x.limitations,1,30)&&x.limitations.every(s=>str(s,1200)),'Invalid candidate membership');
 for(const s of x.sources)assert(fields(s,['id','title','url','locator','observed','observation'])&&key(s.id)&&str(s.title,300)&&https(s.url)&&str(s.locator,200)&&/^\d{4}-\d{2}-\d{2}$/.test(s.observed)&&str(s.observation,1600),'Invalid source metadata');
 const sourceIds=new Set(x.sources.map(s=>s.id));assert(sourceIds.size===x.sources.length,'Duplicate source identity');
 for(const c of x.claims)assert(fields(c,['id','text','sourceIds'])&&key(c.id)&&str(c.text)&&validRefs(c.sourceIds,sourceIds),'Invalid claim or source reference');
 const claimIds=new Set(x.claims.map(c=>c.id));assert(claimIds.size===x.claims.length,'Duplicate claim identity');
 const productIds=[],labels=[],used=new Set();
 for(const [kind,items,label,body] of [['article',x.article,'heading','text'],['terms',x.terms,'term','definition'],['quiz',x.quiz,'question','explanation']]){
  const group=[];
  for(const p of items){
   assert(fields(p,['id',label,body,'claimIds',...(kind==='quiz'?['options','answerIndex']:[])])&&key(p.id)&&str(p[label],400)&&str(p[body])&&validRefs(p.claimIds,claimIds),'Invalid product or claim reference');
   if(kind==='quiz')assert(list(p.options,4,4)&&p.options.every(v=>str(v,300))&&uniq(p.options.map(normal))&&Number.isInteger(p.answerIndex)&&p.answerIndex>=0&&p.answerIndex<4,'Invalid quiz options or answer');
   productIds.push(p.id);group.push(normal(p[label]));labels.push({id:p.id,label:p[label]});p.claimIds.forEach(id=>used.add(id));
  }
  assert(uniq(group),'Duplicate product label');
 }
 assert(uniq(productIds)&&used.size===claimIds.size,'Duplicate product identity or unused claim');
 for(const s of x.scenarios)assert(fields(s,['kind','text','claimIds'])&&s.kind==='hypothetical-teaching-scenario'&&str(s.text)&&validRefs(s.claimIds,claimIds),'Invalid scenario');
 const counts={articleSections:x.article.length,terms:x.terms.length,quiz:x.quiz.length,products:productIds.length,claims:claimIds.size,sourcePages:sourceIds.size,quizOptions:x.quiz.length*4,scenarios:x.scenarios.length};
 assert(fields(x.summary,Object.keys(counts))&&Object.entries(counts).every(([k,v])=>x.summary[k]===v),'Candidate accounting mismatch');
 const target=targetBytes(root,x.base),actualBlob=blob(target),module=JSON.parse(target.toString('utf8'));
 assert(module.chapter_id===x.base.chapter&&Array.isArray(module.sections),'Target chapter mismatch');
 const sections=module.sections.filter(s=>s.id===x.base.section);assert(sections.length===1,'Target section missing or ambiguous');
 const matches=labels.filter(p=>normal(JSON.stringify(module)).includes(normal(p.label))).map(p=>p.id);
 const status=actualBlob!==x.base.blob?'base-drift-reconciliation-required':matches.length?'label-reconciliation-required':'structural-preflight-passed';
 // Source metadata and author sourceReview are declarations, not trusted independent evidence.
 const receipt={schema:'hg-fagverk-candidate-preflight-v1',candidateSha256:sha(bytes),target:{path:x.base.path,chapter:x.base.chapter,section:x.base.section,declaredCommit:x.base.commit,expectedBlob:x.base.blob,actualBlob},counts,exactLabelSubstringMatches:matches,status,sourceBytesReacquired:false,independentApproval:false,semanticDuplicateCheck:false,commitAncestryVerified:false,registerImportAllowed:false,publicationAllowed:false,runtimeAllowed:false,canonicalWrites:0};
 return {...receipt,receiptSha256:sha(JSON.stringify(receipt))};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{assert(process.argv.length===3,'Usage: node scripts/inspect-fagverk-editorial-candidate.mjs CANDIDATE.json');const st=statSync(process.argv[2]);assert(st.isFile()&&st.size<=2*1024*1024,'Invalid candidate input');const r=inspectEditorialCandidate(readFileSync(process.argv[2]));console.log(JSON.stringify(r,null,2));if(r.status!=='structural-preflight-passed')process.exitCode=2;}
 catch(e){console.error('Candidate preflight stopped: '+e.message);process.exitCode=1;}
}
