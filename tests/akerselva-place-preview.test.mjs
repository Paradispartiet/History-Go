import test from "node:test";
import assert from "node:assert/strict";
import {checkIndex} from "../scripts/simulate-akerselva-place-preview.mjs";
test("place preview detects loss, duplicate candidate and old row mutation",()=>{
 const old=[{id:"old",lat:1},{id:"old",lat:2}],targets=[{id:"new"}];
 const ok=checkIndex(old,[...old,{id:"new"}],targets);
 assert.equal(ok.priorRowsUnchanged,true);assert.deepEqual(ok.added,["new"]);assert.deepEqual(ok.collisions,[]);
 const fail=checkIndex(old,[{id:"old",lat:3},{id:"new"},{id:"new"},{id:"unintended"}],targets);
 assert.equal(fail.priorRowsUnchanged,false);assert.deepEqual(fail.collisions,["new"]);assert.deepEqual(fail.unexpectedAdded,["unintended"]);
 assert.deepEqual(checkIndex(old,[],targets).missing,["old","old"]);
});
