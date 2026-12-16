#!/usr/bin/env node
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdtempSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {restoreRegister} from './portable-fagverk-register.mjs';
import {reviewWorklist} from './review-fagverk-knowledge-extension.mjs';

const [source,destination]=process.argv.slice(2);
if(process.argv.length!==4||!isAbsolute(source)||!isAbsolute(destination))throw Error('Absolute source and destination required');
if(!statSync(source).isFile()||statSync(source).size>64*1024*1024)throw Error('Archive too large');
const archiveText=readFileSync(source,'utf8'),archive=JSON.parse(archiveText);
const dir=mkdtempSync(join(tmpdir(),'hg-verified-snapshot-'));
try{
 const db=join(dir,'register.sqlite');
 restoreRegister(archive,db);
 const worklistText=JSON.stringify(reviewWorklist(db));
 const bundle={version:53,archiveDigest:archive.archiveDigest,archiveText,worklistText,worklistSha256:createHash('sha256').update(worklistText).digest('hex')};
 writeFileSync(destination,JSON.stringify(bundle),{flag:'wx',mode:0o600});
}finally{rmSync(dir,{recursive:true,force:true})}
