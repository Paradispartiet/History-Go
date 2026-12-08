const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const sandbox={Float32Array,AbortController,DOMException};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../js/Civication/audio/CivicationSpeechLookahead.js'),'utf8'),sandbox);
const {createSpeechLookahead}=sandbox.CivicationSpeechLookahead;
const req={text:'God morgen.',voiceId:'narrator',language:'nb-NO',rate:1.15,pitch:1};
const pcm=()=>({samples:new Float32Array([0,.2,-.2,0]),sampleRate:24000});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(){const jobs=[];const model=createSpeechLookahead({synthesize(request,signal){return new Promise((resolve,reject)=>jobs.push({request,signal,resolve,reject}));}});return {model,jobs};}
test('explicit preparation and exact reuse without duplicate inference',async()=>{
  const {model,jobs}=fixture();assert.equal(jobs.length,0);const ready=model.prepareNext({...req,privateId:'never forwarded'});await tick();assert.equal(jobs.length,1);assert.equal(jobs[0].request.privateId,undefined);
  const result=pcm();jobs[0].resolve(result);assert.equal(await ready,true);result.samples[1]=NaN;
  const played=await model.synthesize(req,new AbortController().signal);assert.equal(jobs.length,1);assert.ok(Number.isFinite(played.samples[1]));
});
test('inflight preparation is reused by exact request',async()=>{
  const {model,jobs}=fixture();const ready=model.prepareNext(req);const playback=model.synthesize(req,new AbortController().signal);await tick();assert.equal(jobs.length,1);jobs[0].resolve(pcm());await playback;assert.equal(await ready,true);
});
test('changed voice invalidates speculative segment and serializes model use',async()=>{
  const {model,jobs}=fixture();const ready=model.prepareNext(req);await tick();const playback=model.synthesize({...req,voiceId:'other'},new AbortController().signal);await tick();assert.equal(jobs[0].signal.aborted,true);assert.equal(jobs.length,1);jobs[0].resolve(pcm());assert.equal(await ready,false);await tick();assert.equal(jobs.length,2);assert.equal(jobs[1].request.voiceId,'other');jobs[1].resolve(pcm());await playback;
});
test('clearing at a choice boundary drops prepared data',async()=>{
  const {model,jobs}=fixture();const ready=model.prepareNext(req);await tick();model.clear();jobs[0].resolve(pcm());assert.equal(await ready,false);const playback=model.synthesize(req,new AbortController().signal);await tick();assert.equal(jobs.length,2);jobs[1].resolve(pcm());await playback;
});
test('abort rejects consumer promptly even if underlying model ignores cancellation',async()=>{
  const {model,jobs}=fixture();const controller=new AbortController();const ready=model.prepareNext(req);const playback=model.synthesize(req,controller.signal);await tick();controller.abort();await assert.rejects(playback,{name:'AbortError'});assert.equal(jobs[0].signal.aborted,true);jobs[0].resolve(pcm());assert.equal(await ready,false);
});
test('oversized or invalid prepared PCM is never cached',async()=>{
  const {model,jobs}=fixture();const ready=model.prepareNext(req);await tick();jobs[0].resolve({samples:new Float32Array(24000*16),sampleRate:24000});assert.equal(await ready,false);const again=model.prepareNext(req);await tick();jobs[1].resolve({samples:new Float32Array([NaN]),sampleRate:24000});assert.equal(await again,false);
});
test('identical preparation is deduplicated and a consumed slot is not reused',async()=>{
  const {model,jobs}=fixture();const a=model.prepareNext(req),b=model.prepareNext(req);await tick();assert.equal(jobs.length,1);jobs[0].resolve(pcm());assert.equal(await a,true);assert.equal(await b,true);await model.synthesize(req,new AbortController().signal);const again=model.synthesize(req,new AbortController().signal);await tick();assert.equal(jobs.length,2);jobs[1].resolve(pcm());await again;
});
