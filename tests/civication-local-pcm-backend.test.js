const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const sandbox={Float32Array,AbortController};
for(const file of ["CivicationSpeechTransport.js","CivicationLocalPcmBackend.js"]){
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../js/Civication/audio",file),"utf8"),sandbox);
}
const {createTransport}=sandbox.CivicationSpeechTransport;
const {createLocalPcmBackend}=sandbox.CivicationLocalPcmBackend;
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const req={text:"Du kjenner en svak lokt.",rate:1.15,pitch:1,voiceId:"nb-1"};
function fixture(){
  const jobs=[],sources=[],buffers=[],events=[];
  const context={state:"suspended",destination:{},resume(){this.state="running";return Promise.resolve();},
    createBuffer(channels,length,rate){const buffer={channels,length,rate,copyToChannel(samples){this.samples=samples;}};buffers.push(buffer);return buffer;},
    createBufferSource(){const source={started:0,stopped:0,disconnected:0,connect(){},disconnect(){this.disconnected++;},start(){this.started++;},stop(){this.stopped++;this.onended?.();}};sources.push(source);return source;}};
  const model={synthesize(request,signal){return new Promise((resolve,reject)=>jobs.push({request,signal,resolve,reject}));}};
  const transport=createTransport(createLocalPcmBackend(model,context));
  const listener={end(){events.push("end");},error(reason){events.push(reason.message);}};
  return {transport,jobs,sources,buffers,events,listener,context};
}
const pcm=()=>({samples:new Float32Array([0,.2,-.2,0]),sampleRate:24000});
test("local model output is played as native-rate PCM without MP3 or a second tempo change",async()=>{
  const f=fixture();assert.equal(f.jobs.length,0);f.transport.speak(req,f.listener);await tick();
  assert.equal(f.jobs[0].request.rate,1.15);f.jobs[0].resolve(pcm());await tick();
  assert.equal(f.buffers[0].rate,24000);assert.equal(f.sources[0].started,1);
  assert.deepEqual(f.events,[]);f.sources[0].onended();assert.deepEqual(f.events,["end"]);
});
test("shared model samples are copied into an ordinary buffer before playback",async()=>{
  const f=fixture();f.transport.speak(req,f.listener);await tick();
  const samples=new Float32Array(new SharedArrayBuffer(16));
  samples.set([0,.25,-.25,0]);
  f.jobs[0].resolve({samples,sampleRate:24000});await tick();
  const copied=f.buffers[0].samples;
  assert.notEqual(copied,samples);
  assert.equal(copied.buffer instanceof ArrayBuffer,true);
  assert.deepEqual(Array.from(copied),[0,.25,-.25,0]);
  samples[1]=NaN;
  assert.equal(copied[1],.25);
  f.sources[0].onended();assert.deepEqual(f.events,["end"]);
});
test("cancel during synthesis aborts and ignores late audio",async()=>{
  const f=fixture();f.transport.speak(req,f.listener);await tick();
  f.transport.cancel();assert.equal(f.jobs[0].signal.aborted,true);
  f.jobs[0].resolve(pcm());await tick();assert.equal(f.sources.length,0);assert.deepEqual(f.events,[]);
});
test("cancel during playback stops sound and does not advance",async()=>{
  const f=fixture();f.transport.speak(req,f.listener);await tick();f.jobs[0].resolve(pcm());await tick();
  const late=f.sources[0].onended;f.transport.cancel();late();
  assert.equal(f.sources[0].stopped,1);assert.deepEqual(f.events,[]);
});
test("invalid model audio fails without playing",async()=>{
  const f=fixture();f.transport.speak(req,f.listener);await tick();
  f.jobs[0].resolve({samples:new Float32Array([NaN]),sampleRate:24000});await tick();
  assert.deepEqual(f.events,["Invalid PCM sample"]);assert.equal(f.sources.length,0);
});
test("a suspended audio context does not trigger model inference",async()=>{
  const f=fixture();f.context.resume=()=>Promise.resolve();f.transport.speak(req,f.listener);await tick();
  assert.equal(f.jobs.length,0);assert.deepEqual(f.events,["Audio context unavailable"]);
});
test("replacement prevents an older model job from playing",async()=>{
  const f=fixture();f.transport.speak(req,f.listener);await tick();f.transport.speak(req,f.listener);await tick();
  f.jobs[1].resolve(pcm());f.jobs[0].resolve(pcm());await tick();
  assert.equal(f.sources.length,1);assert.equal(f.jobs[0].signal.aborted,true);f.sources[0].onended();
  assert.deepEqual(f.events,["end"]);
});
