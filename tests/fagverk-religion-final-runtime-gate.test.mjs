import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {assertReligionFinalRuntimeActivationGate,validateReligionFinalRuntimeActivation} from '../scripts/lib/religion-area-current-validator.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const completion=read('data/fag/religion/religion_university_completion_v1.json');
const refs=['js/fagverk-subject-model.js'];
const pattern=/data\/fagverk\/religion\/emneartikler|history_go_religion_topic_article_v1/i;
function scan(relative){
 if(!fs.existsSync(path.join(root,relative)))return [];
 const s=fs.statSync(path.join(root,relative));
 if(s.isDirectory())return fs.readdirSync(path.join(root,relative)).flatMap(name=>scan(path.join(relative,name)));
 return /\.(?:js|json|mjs|ts)$/i.test(relative)&&pattern.test(fs.readFileSync(path.join(root,relative),'utf8'))?[relative]:[];
}
test('final gate requires real complete 72/72 and exact approved runtime reference',()=>{
 assert.throws(()=>assertReligionFinalRuntimeActivationGate({...completion,complete_ready:false},refs),/sluttporten/);
 assert.throws(()=>assertReligionFinalRuntimeActivationGate({...completion,standalone_article_count:71},refs),/sluttporten/);
 assert.throws(()=>assertReligionFinalRuntimeActivationGate(completion,[...refs,'js/rogue-runtime.js']),/Ugodkjente/);
 assert.throws(()=>assertReligionFinalRuntimeActivationGate(completion,[]),/Ugodkjente/);
 assert.deepEqual(validateReligionFinalRuntimeActivation([]),{runtimeReferences:[],activation:'not_connected'});
});
test('actual current runtime scan and all 12 final area packets, not projected milestones',()=>{
 const actual=['js','data/integrations','data/historygo','data/religion'].flatMap(scan).sort();
 assert.deepEqual(actual,refs);
 const result=validateReligionFinalRuntimeActivation(actual);
 assert.deepEqual(result,{runtimeReferences:refs,activation:'final_completion_verified',areas:12,articles:72,claims:432,sourceRecords:235});
});
test('historical milestone report remains frozen while current activation is separately visible',async()=>{
 const {auditReligionTheoryMethodArticles}=await import('../scripts/audit-fagverk-religion-theory-method-articles-v1.mjs');
 const {report,currentActivation}=auditReligionTheoryMethodArticles({checkReport:true});
 assert.deepEqual(report.editorial.runtimeReferences,[]);
 assert.equal(report.coverage.materializedArticleCount,6);
 assert.equal(currentActivation.activation,'final_completion_verified');
 assert.deepEqual(currentActivation.runtimeReferences,refs);
 assert.throws(()=>auditReligionTheoryMethodArticles({writeReport:true,checkReport:false}),/frosset/);
});
