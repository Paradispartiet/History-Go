import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateOriginal,chooseCandidates,matchesSha1} from '../scripts/build-people-review-previews.mjs';
test('only original Commons HTTPS assets are allowed',()=>{
  assert.equal(validateOriginal('https://upload.wikimedia.org/wikipedia/commons/a/ab/A.jpg?x=1').href,'https://upload.wikimedia.org/wikipedia/commons/a/ab/A.jpg');
  for(const url of ['https://example.com/a.jpg','http://upload.wikimedia.org/wikipedia/commons/a.jpg','https://upload.wikimedia.org/wikipedia/commons/thumb/a.jpg','https://user@upload.wikimedia.org/wikipedia/commons/a.jpg']) assert.throws(()=>validateOriginal(url));
});
test('review selection is bounded and never selects approved or insufficient candidates',()=>{
  const row={personId:'a',approved:false,rank:1,quality:{analysisStatus:'complete'},identity:{status:'strong'},candidateId:'a1'};
  const rows=[{...row,candidateId:'a2',rank:2},row,{...row,candidateId:'a3',approved:true},{...row,candidateId:'a4',identity:{status:'insufficient'}}];
  assert.deepEqual(chooseCandidates(rows,['a'],2).map(c=>c.candidateId),['a1','a2']);
  assert.throws(()=>chooseCandidates(rows,['a','a'],1));
  assert.throws(()=>chooseCandidates(rows,['b'],1));
  assert.throws(()=>chooseCandidates(rows,['a'],6));
});
test('exact original digest must match hex or Commons base36 SHA-1',()=>{
 const bytes=Buffer.from('abc'),hex='a9993e364706816aba3e25717850c26c9cd0d89d';
 assert.equal(matchesSha1(bytes,hex),true);
 assert.equal(matchesSha1(bytes,BigInt('0x'+hex).toString(36)),true);
 assert.equal(matchesSha1(bytes,'wrong'),false);
});
