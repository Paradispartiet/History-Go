'use strict';
const {lesson,createPractice}=require('../js/Civication/academy/civicationAcademyPilot.js');
function runTests(lesson,createPractice){
  const tests=[];
  function assert(ok,msg){if(!ok)throw Error(msg);}
  function test(name,fn){fn();tests.push(name);}
  const initial={wallet:42,tracks:["existing"],career:{activeJob:"jobb"},score:99};let state=JSON.parse(JSON.stringify(initial)),writes=0;
  const host={getState:()=>state,setState:p=>{writes++;state={...state,...p};}};
  let s=createPractice(lesson,host);
  test("open/read has no writes",()=>assert(s.progress().attemptCount===0&&writes===0,"read"));
  test("missing host fails closed",()=>assert(!createPractice(lesson,null).submit("a",["B","B","A"]).ok,"host"));
  test("incomplete answer rejected",()=>assert(!s.submit("a",["B"]).ok&&writes===0,"invalid"));
  test("first attempt graded",()=>{const r=s.submit("a",["B","B","A"]);assert(r.ok&&r.score===3&&r.passed&&writes===1,"grade");});
  test("exact retry is idempotent",()=>assert(s.submit("a",["B","B","A"]).replayed&&writes===1,"replay"));
  test("changed retry rejected",()=>assert(!s.submit("a",["A","B","A"]).ok&&writes===1,"conflict"));
  test("reload restores attempts",()=>{s=createPractice(lesson,host);assert(s.progress().latest.score===3&&s.progress().attemptCount===1,"reload");});
  test("second attempt replaces latest result",()=>assert(s.submit("b",["A","A","B"]).score===0&&!s.progress().latest.passed&&s.progress().attemptCount===2,"latest"));
  test("state fields preserved",()=>assert(Object.keys(initial).every(k=>JSON.stringify(initial[k])===JSON.stringify(state[k])),"other state"));
  test("wrong version not overwritten",()=>{const bad={academy_practice_v1:[{version:"old"}]};let n=0;assert(!createPractice(lesson,{getState:()=>bad,setState:()=>n++}).submit("x",["B","B","A"]).ok&&n===0,"version");});
  test("write failure not success",()=>assert(!createPractice(lesson,{getState:()=>({}),setState:()=>{throw Error("quota");}}).submit("x",["B","B","A"]).ok,"quota"));
  test("silent storage failure not success",()=>assert(!createPractice(lesson,{getState:()=>({}),setState:()=>{}}).submit("x",["B","B","A"]).ok,"silent"));
  test("score is recomputed from answers",()=>{const row={version:lesson.version,moduleId:lesson.id,attempts:[{id:"x",answers:["A","A","B"],score:3,passed:true}]};assert(!createPractice(lesson,{getState:()=>({academy_practice_v1:[row]}),setState:()=>{}}).progress().latest.passed,"tamper score");});
  test("sparse answer array rejected",()=>{const before=writes;assert(!s.submit("sparse",Array(3)).ok&&writes===before,"sparse");});
  return tests;
}
const results=runTests(lesson,createPractice);for(const name of results)console.log('PASS '+name);console.log(results.length+' tests passed');


 // Run the adapter against Civication's actual state module, with simulated storage.
 const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
 const hostCode=fs.readFileSync(path.join(__dirname,'../js/Civication/core/civicationState.js'),'utf8');
 const values=new Map();
 const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};
 function createHost(){const window={localStorage:storage,dispatchEvent:()=>{}};new Function('window','localStorage',hostCode)(window,storage);return window.CivicationState;}
 const host=createHost();
 host.setState({career:{reputation:73},score:18,tracks:['existing'],track_progress:{existing:2}});
 const before=JSON.stringify(host.getState()), initialKeys=[...values.keys()];
 const practice=createPractice(lesson,host);
 assert.equal(practice.progress().attemptCount,0);
 assert.equal(JSON.stringify(host.getState()),before);
 assert.equal(practice.submit('actual-host-test',['B','B','A']).passed,true);
 const other=host.getState();delete other.academy_practice_v1;
 assert.equal(JSON.stringify(other),before);
 assert.equal(practice.submit('actual-host-test',['B','B','A']).replayed,true);
 assert.equal(createPractice(lesson,createHost()).progress().latest.score,3);
 assert.deepEqual([...values.keys()],initialKeys);
 console.log('PASS actual CivicationState with simulated localStorage: six invariants');
