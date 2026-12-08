import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {searchAtlas,quizResult} from "../js/leksikon/dikotomiatlas.mjs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const data=JSON.parse(read("data/leksikon/sprak/dikotomiatlas/preview.json"));
test("all original conflict IDs, references and meta drafts survive",()=>{
 assert.equal(data.articles.length,89);
 assert.equal(new Set(data.articles.map(a=>a.id)).size,89);
 assert.equal(data.articles.filter(a=>a.kind==="conflict").length,57);
 assert.equal(data.articles.filter(a=>a.kind==="meta").length,8);
 assert.equal(data.articles.filter(a=>a.kind==="general").length,24);
 assert.ok(data.articles.filter(a=>a.kind==="general").every(a=>a.external_sources.length&&a.example_origin==="constructed"));
 assert.equal(data.articles.reduce((n,a)=>n+(a.source_refs?.length??0),0),58);
 assert.ok(data.articles.every(a=>a.status==="editorial_draft"));
});
test("candidate groups remain separate, all occurrences are preserved",()=>{
 assert.equal(data.candidates.length,3302);
 assert.equal(data.multi.length,4);
 assert.equal(new Set(data.candidates.map(p=>p.id)).size,3302);
 assert.equal(data.candidates.reduce((n,p)=>n+p.wordings.length,0)+data.multi.length,3326);
 assert.equal([...data.candidates,...data.multi].reduce((n,p)=>n+p.occurrences,0),14330);
 assert.ok(data.candidates.every(p=>p.status==="unreviewed"));
});
test("both poles, normalization and filters",()=>{
 for(const query of ["autoritet","tillit"])assert.ok(searchAtlas(data,{query,limit:60}).items.some(a=>a.id==="conflict:autoritet_vs_tillit"));
 for(const query of ["varm","kald"])assert.ok(searchAtlas(data,{query,subject:"sprak",limit:60}).items.some(a=>a.id==="general:varm_kald"));
 assert.ok(searchAtlas(data,{subject:"filosofi",limit:60}).items.some(a=>a.id==="general:kropp_sinn"));
 assert.equal(searchAtlas(data,{query:"  TEORI  "}).total,searchAtlas(data,{query:"teori"}).total);
 assert.equal(searchAtlas(data,{subject:"by",limit:60}).total,28);
 assert.equal(searchAtlas(data,{query:"zzqqzzqq"}).total,0);
});
test("view selection and pagination",()=>{
 assert.equal(searchAtlas(data).total,89);
 assert.equal(searchAtlas(data,{view:"candidates"}).total,3302);
 assert.equal(searchAtlas(data,{view:"multi"}).total,4);
 assert.equal(searchAtlas(data,{view:"candidates",page:9999}).page,110);
 assert.equal(searchAtlas(data,{view:"candidates",limit:1000}).items.length,60);
});
test("quiz scores and incomplete answers",()=>{
 const q=data.quiz.questions;
 assert.equal(q.length,12);
 assert.deepEqual([0,1,2].map(i=>q.filter(x=>x.correct_index===i).length),[4,4,4]);
 assert.deepEqual(quizResult(q,q.map(x=>x.correct_index)),{answered:12,correct:12,total:12});
 assert.deepEqual(quizResult(q,[]),{answered:0,correct:0,total:12});
});
test("menu links to standalone preview, page links back",()=>{
 assert.match(read("index.html"),/id="btnDikotomiatlas"[^>]*href="dikotomiatlas.html"/);
 const page=read("dikotomiatlas.html");
 assert.match(page,/href="index.html"/);
 assert.match(page,/src="js\/leksikon\/dikotomiatlas.mjs"/);
 assert.match(page,/href="css\/dikotomiatlas.css"/);
 assert.match(page,/Redaksjonell forhåndsvisning/);
});
