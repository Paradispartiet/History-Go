'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const C = require('../js/Civication/lifestory/lifestoryContent');
const S = require('../js/Civication/lifestory/lifestoryState');
const R = require('../js/Civication/lifestory/lifestoryRunner');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const manifest = read(C.MANIFEST_PATH);
function contentFor(roleId) {
  const role = manifest.roles[roleId];
  return C.buildContent({role: read(role.role), roleThreads: read(role.threads),
    roleScenes: read(role.scenes), phaseDefinitions: read(manifest.shared.phaseDefinitions),
    lifeThreads: read(manifest.life.threads), lifeScenes: read(manifest.life.scenes)});
}
for (const [route, switchRole] of [[0,false],[1,false],[0,true]]) {
  let content = contentFor('arbeidsledig'), state = S.createInitialState(content);
  const fixed = {d2_en_retning:'skape', wave_e_life21_d8_foerste_spor:'skape',
    wave_e_life21_d15_tredje_uke:'skape',wave_e_life21_d21_skape_veien:'skaper'};
  for (let day=1;day<=30;day++) {
    if (switchRole && day===24) { content=contentFor('renholder'); state=S.selectRole(state,content); }
    assert.equal(state.livsdag,day);
    let count=0;
    while(!state.dagFerdig) {
      const scene=R.selectNextScene(state,content);
      if(!scene) {R.advance(state,content);continue;}
      const choices=scene.valg.filter(c=>!c.handling&&!c.skills_requirement);
      const choice=scene.valg.find(c=>c.id===fixed[scene.id])||choices[route%choices.length]||scene.valg[0];
      R.applyChoice(state,content,scene.id,choice.id);
      assert.ok(++count<220);
    }
    if(day>=22) {
      const events=state.arkiv.filter(e=>e.livsdag===day && /^wave_e_life21_d(2[2-9]|30)_/.test(e.sceneId));
      assert.equal(events.length,1);
      assert.ok(state.privatHistorie.flagg['life21_month_d'+day]!==undefined);
      assert.ok(count>0);
    }
    const saved=JSON.stringify(state);state=JSON.parse(saved);assert.equal(JSON.stringify(state),saved);
    if(day<30) R.startNextDay(state,content);
  }
  assert.equal(new Set(state.arkiv.map(row=>row.sceneId)).size,state.arkiv.length);
  assert.equal(state.livsdag,30);
}
console.log('PASS: 30-day shared private story, two unemployed choice routes and a content/state role-switch route. Not browser, employment offer or wallet acceptance.');
