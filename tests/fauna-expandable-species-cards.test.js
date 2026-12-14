const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const read = p=>fs.readFileSync(p,"utf8");
const js=read("js/ui/nature-explorer.js");
const css=read("css/nature-explorer.css");
const html=read("finn-fauna.html");
test("species card script parses",()=>assert.doesNotThrow(()=>new vm.Script(js)));
test("fauna has accessible expansion and close controls",()=>{
 assert.match(html,/id="natureExpand"[^>]*aria-pressed="false"/);
 assert.match(html,/id="natureClose"[^>]*aria-label="Lukk art"/);
 assert.match(js,/classList\.toggle\("ne-expanded",expanded\)/);
 assert.match(js,/setAttribute\("aria-pressed",String\(expanded\)\)/);
 assert.match(js,/dialog\.addEventListener\("close"/);
});
test("viewport expansion is responsive and does not crop species",()=>{
 assert.match(css,/\.ne-expanded\{[^}]*height:100dvh/);
 assert.match(css,/\.ne-expanded \.ne-dialog-image\{[^}]*object-fit:contain/);
 assert.match(css,/\.ne-expanded \.ne-fact-grid\{[^}]*grid-template-columns/);
 assert.match(css,/env\(safe-area-inset-bottom\)/);
});
test("existing collection remains read-only and flora has no expansion control",()=>{
 assert.doesNotMatch(js,/localStorage\.setItem\(/);
 assert.doesNotMatch(read("finn-flora.html"),/id="natureExpand"/);
 assert.match(js,/if\(!expandButton\)return/);
 assert.match(js,/link\.href="index\.html#\/map"/);
});
