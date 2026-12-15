const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const html = fs.readFileSync(path.join(__dirname,"../qa/civication-norsk-lyttelab.html"),"utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match=>match[1]);
assert.equal(scripts.length,1);
const source=scripts[0];
test("standalone listening lab compiles and exposes no automatic network or microphone workflow",()=>{
  new vm.Script(source);
  assert.doesNotMatch(source,/\b(?:fetch|XMLHttpRequest|WebSocket|getUserMedia|SpeechRecognition)\b/);
  assert.doesNotMatch(html,/<script[^>]+src=|<audio[^>]+src=/);
  assert.equal((source.match(/synth\.speak\(/g)||[]).length,1);
  assert.match(source,/addEventListener\("click",\(\)=>play\(sample,variant\)\)/);
  assert.match(source,/window\.addEventListener\("pagehide",stop\)/);
});
test("fixed listening corpus covers feedback and preserves a fast default",()=>{
  for(const id of ["u","d","l","lukt","melodi","dialog","valg","tall"])assert.ok(source.includes('id:"'+id+'"'));
  assert.match(html,/value="1\.15" selected/);
  assert.ok(source.includes("svak lukt"));
  assert.ok(source.includes("svak lokt"));
  assert.match(source,/trial\.rating=score/);
  assert.match(source,/link\.download="civication-lytterapport\.json"/);
});
