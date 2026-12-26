import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source = readFileSync(new URL('../js/learningLog.js', import.meta.url), 'utf8');
const key = 'hg_learning_log_v1';
const owner = 'account-a';
const legacy = {type:'quiz_perfect',id:'legacy',targetId:'legacy',categoryId:'musikk'};
const input = {id:'12345678-1234-1234-1234-123456789abc',categoryId:'musikk',subjectId:'musikk',
  setId:'pathway_music',questionIds:['q1','q2','q3','q4','q5'],correctCount:4,ts:12345};
function harness(initial) {
  const store = initial || new Map([['historygo_cloud_owner_v1',owner],['aha_profile_id',owner],[key,JSON.stringify([legacy])]]);
  const state = {actual:owner,anonymous:false,readback:{ok:true},allowed:true,fail:false,scheduled:0,updates:0};
  const localStorage = {getItem:k=>store.get(k)??null,setItem(k,v){if(state.fail)throw Error('quota');store.set(k,v);},removeItem:k=>store.delete(k)};
  const window = {get HGLoginGate(){return {ready:Promise.resolve(state.allowed)}},
    HistoryGoAHAAuth:{get ready(){return Promise.resolve({signed_in:true,profile_id:owner,readback:state.readback})},
      getClient:async()=>({auth:{getUser:async()=>({data:{user:{id:state.actual,is_anonymous:state.anonymous}}})}}),
      startAutosave(){},scheduleAutosave(){state.scheduled++;}},
    dispatchEvent(){state.updates++;}};
  vm.runInNewContext(source,{window,localStorage,Event:class{}});
  return {store,state,api:window.HGLearningLog};
}
test('practice appends once, restores after reload, preserves ordinary quiz history and schedules backup',async()=>{
  const {store,state,api}=harness();
  assert.equal(await api.verifyStudyOwner(),owner);
  assert.equal((await api.recordStudyPractice(owner,input)).ok,true);
  assert.equal((await api.recordStudyPractice(owner,input)).duplicate,true);
  assert.equal((await api.recordStudyPractice(owner,{...input,correctCount:5})).ok,false);
  assert.equal(state.scheduled,1);assert.equal(state.updates,1);
  assert.equal(api.getQuizHistory().length,1);
  const restored=harness(store);
  const history=await restored.api.getStudyPracticeHistory(owner);
  assert.equal(history.length,1);assert.equal(history[0].correctCount,4);
  assert.equal(history[0].masteryRecorded,false);
  assert.equal(JSON.parse(store.get(key))[0].id,'legacy');
});
test('authentication, readback, owner mismatch and anonymous sessions fail closed',async()=>{
  const {store,state,api}=harness();
  await api.recordStudyPractice(owner,input);
  state.actual='account-b';
  assert.equal(await api.getStudyPracticeHistory(owner),null);
  assert.equal((await api.recordStudyPractice(owner,input)).ok,false);
  state.actual=owner;store.set('historygo_cloud_owner_v1','account-b');
  assert.equal(await api.verifyStudyOwner(),null);
  store.set('historygo_cloud_owner_v1',owner);state.anonymous=true;
  assert.equal(await api.verifyStudyOwner(),null);
  state.anonymous=false;state.readback={ok:false,reason:'read_error'};
  assert.equal(await api.verifyStudyOwner(),null);
  state.readback={ok:false,reason:'no_remote_historygo_payload'};
  assert.equal(await api.verifyStudyOwner(),owner);
  state.allowed=false;assert.equal(await api.verifyStudyOwner(),null);
});
test('invalid or corrupt events do not overwrite the shared log; foreign and duplicate events are excluded',async()=>{
  const {store,state,api}=harness();
  await api.recordStudyPractice(owner,input);
  const old=store.get(key);
  assert.equal((await api.recordStudyPractice(owner,{...input,id:'not-a-uuid'})).ok,false);
  state.fail=true;
  assert.equal((await api.recordStudyPractice(owner,{...input,id:'22345678-1234-1234-1234-123456789abc'})).ok,false);
  state.fail=false;assert.equal(store.get(key),old);
  store.set(key,'broken');
  assert.equal((await api.recordStudyPractice(owner,input)).ok,false);
  assert.equal(store.get(key),'broken');
  const event=JSON.parse(old)[1];
  store.set(key,JSON.stringify([...JSON.parse(old),event,{...event,ownerId:'account-b',id:'32345678-1234-1234-1234-123456789abc'}]));
  assert.equal((await api.getStudyPracticeHistory(owner)).length,1);
  store.set(key,JSON.stringify([...JSON.parse(old),{...event,correctCount:5}]));
  assert.equal((await api.getStudyPracticeHistory(owner)).length,0);
});
