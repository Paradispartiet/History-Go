import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import vm from 'node:vm';
const root=new URL('../',import.meta.url),read=p=>fs.readFileSync(new URL(p,root),'utf8');
const review=JSON.parse(read('data/natur/fauna/illustration-candidate-sandveps-20261205.json'));
assert.equal(review.status,'candidate_not_activated');
assert.equal(review.approvedForPublication,false);
assert.equal(review.catalogId,'emne_fauna_sandveps');
assert.equal(review.existingQuizId,'quiz_fauna_sandveps');
assert.equal(review.depictedScientificName,'Ammophila sabulosa');
assert(review.exampleLabel.includes('én av flere arter i Ammophila-gruppen'));
const bytes=fs.readFileSync(new URL(review.src,root));
assert.equal(bytes.length,589840);
assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),'858f064679fa3019b8dcc7e7c8878aca0ee38d75ca10ceb35944388d20e32563');
assert.equal(crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+bytes.length+'\0'),bytes])).digest('hex'),review.gitBlobSha);
assert.equal(bytes.toString('ascii',12,16),'VP8L');
const bits=bytes.readUInt32LE(21);
assert.deepEqual([(bits&0x3fff)+1,((bits>>>14)&0x3fff)+1],[1024,1536]);
const context={window:{}};vm.runInNewContext(read('js/ui/nature-fauna-approved.js'),context);
const approved=context.window.HG_NATURE_FAUNA_APPROVED;
assert.equal(approved.count,67,'Exactly one distinct approved replacement');
assert.notEqual(approved.get(review.catalogId)?.src,review.src,'Rejected v1 candidate must not be activated');
const canonical=JSON.parse(read('data/natur/fauna/insekter_humler_og_veps.json')).find(x=>x.id===review.catalogId);
assert.equal(canonical.latin,review.scientificName);
assert.deepEqual(canonical.quiz_ids,[review.existingQuizId]);
const manifest=JSON.parse(read('data/runtime/nature-all.json'));
const runtime=manifest.groups.fauna.flatMap(p=>JSON.parse(read(p))).find(x=>x.id===review.catalogId);
assert.deepEqual(runtime,canonical,'Existing runtime and canonical group must stay in sync');
assert.equal(review.qualityReview.gatePassed,false);
assert.equal(review.qualityReview.total,22);
console.log('Sandveps #67 candidate: exact lossless binary, group/quiz preservation, pending gate and no premature activation verified');

for (const variant of review.revisionCandidates || []) {
 const b=fs.readFileSync(new URL(variant.path,root));
 assert.equal(b.length,variant.sizeBytes);
 assert.equal(crypto.createHash("sha256").update(b).digest("hex"),variant.sha256);
 assert.equal(variant.reviewStatus,"not_approved");
}
