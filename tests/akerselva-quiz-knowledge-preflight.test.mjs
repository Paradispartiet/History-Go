import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {SPECS,validateDraft,temporaryBrief} from "../scripts/simulate-akerselva-quiz-knowledge.mjs";
const read=p=>fs.readFile(new URL("../"+p,import.meta.url),"utf8").then(JSON.parse);
const root="docs/research/akerselva-nine-sites-20261210";
const m=await read("data/quiz/manifest.json");
const rows=await Promise.all(SPECS.map(async([cat,id,v])=>({n:{cat,id,quiz:"data/quiz/"+cat+"/"+id+"_sets.json"},d:await read(root+"/quiz-"+v+"/"+id+"-sets-draft.json"),b:await read("data/quiz/production_briefs/"+cat+"/"+id+".json")})));
test("all seven drafts: 147 unique IDs, read-only validation",()=>{const ids=new Set(),refs=new Set(),before=JSON.stringify(rows);for(const {d,b,n} of rows)assert.equal(validateDraft(d,b,m,n,ids,refs).questions,21);assert.equal(ids.size,147);assert.equal(refs.size,147);assert.equal(JSON.stringify(rows),before)});
test("partial review is reported and never promoted",()=>{const {d,b,n}=rows.find(x=>x.n.id==="voyenbrua");assert.ok(validateDraft(d,b,m,n).unreviewedSources.length);const p=temporaryBrief(b,n);assert.equal(p.status,"partial");assert.deepEqual(p.sources,b.sources)});
test("refuses active target",()=>{const {d,b,n}=rows[0],x=structuredClone(m);x.sets.push({targetId:n.id});assert.throws(()=>validateDraft(d,b,x,n),/active target/)});
test("refuses duplicate identity and bad answer",()=>{const {d,b,n}=rows[0];assert.throws(()=>validateDraft(d,b,m,n,new Set([d.sets[0].questions[0].id])),/identity/);const x=structuredClone(d);x.sets[0].questions[0].answer="bad";assert.throws(()=>validateDraft(x,b,m,n),/bad answer/)});
test("refuses ungrounded binding in opening",()=>{const {d,b,n}=rows[0],x=structuredClone(d);x.sets[0].questions[0].method_id="met_feltobservasjon";assert.throws(()=>validateDraft(x,b,m,n),/opening binding/)});
test("refuses missing method guidance",()=>{const {d,b,n}=rows[0],x=structuredClone(d);delete x.sets[2].questions.find(q=>q.method_id).guidance_basis;assert.throws(()=>validateDraft(x,b,m,n),/missing guidance/)});

test("refuses missing concept metadata",()=>{const {d,b,n}=rows[0],x=structuredClone(d);delete x.sets[0].questions[0].concepts;assert.throws(()=>validateDraft(x,b,m,n),/missing editorial concepts/)});
