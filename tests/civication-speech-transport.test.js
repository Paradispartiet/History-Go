const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname,"../js/Civication/audio/CivicationSpeechTransport.js"),"utf8");
const sandbox = {};
vm.runInNewContext(source,sandbox);
const {createTransport,createSystemBackend}=sandbox.CivicationSpeechTransport;
const req={text:"Du kjenner en svak lokt.",voiceId:"nb-1",rate:1.15,pitch:1};
function fixture(){
  const calls=[], events=[];let cancels=0;
  const transport=createTransport({speak(r,e){calls.push({r,e});},cancel(){cancels++;}});
  const listen={end:()=>events.push("end"),error:reason=>events.push(reason)};
  return {transport,calls,events,listen,cancels:()=>cancels};
}
test("does not start automatically and projects only speech parameters",()=>{
  const f=fixture();
  assert.equal(f.calls.length,0);
  f.transport.speak({...req,accountId:"private",sceneId:"secret"},f.listen);
  assert.equal(f.calls.length,1);
  assert.equal(f.calls[0].r.rate,1.15);
  assert.equal(f.calls[0].r.language,"nb-NO");
  assert.equal(f.calls[0].r.accountId,undefined);
  assert.equal(f.calls[0].r.sceneId,undefined);
  assert.equal(f.transport.isActive(),true);
  f.calls[0].e.end();f.calls[0].e.end();f.calls[0].e.error("late");
  assert.deepEqual(f.events,["end"]);
  assert.equal(f.transport.isActive(),false);
});
test("cancel and replacement ignore all stale completions",()=>{
  const f=fixture();
  f.transport.speak(req,f.listen);
  f.transport.speak(req,f.listen);
  assert.equal(f.cancels(),1);
  f.calls[0].e.end();
  f.transport.cancel();
  f.calls[1].e.error("stale");
  assert.equal(f.cancels(),2);
  assert.deepEqual(f.events,[]);
});
test("backend failure never retries or advances",()=>{
  const f=fixture();
  f.transport.speak(req,f.listen);f.calls[0].e.error("unavailable");
  assert.deepEqual(f.events,["unavailable"]);
  assert.equal(f.calls.length,1);
  assert.equal(f.transport.isActive(),false);
  const broken=createTransport({speak(){throw Error("broken");},cancel(){}});
  let error;
  broken.speak(req,{end(){assert.fail("unexpected completion");},error:e=>error=e});
  assert.equal(error.message,"broken");
});
test("system backend preserves rate and voice without creating network requests",()=>{
  let utterance,cancels=0;
  const synthesis={speak(u){utterance=u;},cancel(){cancels++;},getVoices:()=>[{voiceURI:"nb-1",lang:"nb-NO"}]};
  const backend=createSystemBackend(synthesis,class {constructor(text){this.text=text;}});
  const transport=createTransport(backend);
  let ended=0;
  transport.speak(req,{end:()=>ended++,error:()=>assert.fail("unexpected error")});
  assert.equal(utterance.rate,1.15);
  assert.equal(utterance.text,req.text);
  assert.equal(utterance.voice.voiceURI,"nb-1");
  utterance.onend();
  assert.equal(ended,1);
  transport.speak(req,{end:()=>ended++,error:()=>assert.fail("unexpected error")});
  transport.cancel();utterance.onend();
  assert.equal(ended,1);assert.equal(cancels,1);
});
test("invalid parameters are rejected before speaking",()=>{
  const f=fixture();
  assert.throws(()=>f.transport.speak({...req,rate:0},f.listen),/Invalid speech request/);
  assert.equal(f.calls.length,0);
});
