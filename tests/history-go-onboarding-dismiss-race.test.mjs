import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';
const code=fs.readFileSync('js/ui/onboarding-welcome.js','utf8');
function harness(){
 const dom=new JSDOM('<html><body></body></html>',{url:'https://history-go.test/',runScripts:'outside-only'});
 const w=dom.window,timers=new Map();let id=0;const events=[];
 for(const e of ['hg:onboardingOpened','hg:onboardingClosed'])w.addEventListener(e,()=>events.push(e));
 w.__HG_APP_READY__=false;w.__HG_ROUTER_STARTED__=false;
 w.setTimeout=fn=>{timers.set(++id,fn);return id;};
 w.clearTimeout=id=>timers.delete(id);
 w.eval(code);
 function tick(){for(const [k,fn] of [...timers]){timers.delete(k);fn();}}
 function ready(){w.__HG_APP_READY__=true;w.dispatchEvent(new w.Event('hg:appReady'));w.__HG_ROUTER_STARTED__=true;w.dispatchEvent(new w.Event('hg:routerReady'));}
 return {w,timers,events,tick,ready,close:()=>w.close()};
}
test('an explicit dismiss while automatic welcome is scheduled but not built is final; manual welcome remains available',()=>{
 const t=harness();try{
 t.w.HGOnboarding.maybeShowOnFirstVisit();t.ready();
 assert.equal(t.timers.size,1,'the welcome is pending after both readiness gates');
 assert.equal(t.w.document.getElementById('hgOnboardingModal'),null);
 t.w.HGOnboarding.close();t.tick();
 assert.notEqual(t.w.document.getElementById('hgOnboardingModal')?.getAttribute('aria-hidden'),'false','dismiss must not open a delayed modal over another surface');
 assert.equal(t.w.localStorage.getItem('hg_onboarding_shown_v1'),'1');
 assert.equal(t.events.filter(e=>e==='hg:onboardingOpened').length,0);
 t.w.openOnboarding();assert.equal(t.w.document.getElementById('hgOnboardingModal').getAttribute('aria-hidden'),'false');
 t.w.HGOnboarding.close();assert.equal(t.w.document.getElementById('hgOnboardingModal').getAttribute('aria-hidden'),'true');
 }finally{t.close();}
});
test('without dismissal first visit still opens after both readiness signals',()=>{
 const t=harness();try{
 t.w.HGOnboarding.maybeShowOnFirstVisit();assert.equal(t.timers.size,0);
 t.ready();t.tick();assert.equal(t.w.document.getElementById('hgOnboardingModal').getAttribute('aria-hidden'),'false');
 assert.equal(t.w.localStorage.getItem('hg_onboarding_shown_v1'),null);
 t.w.HGOnboarding.close();assert.equal(t.w.localStorage.getItem('hg_onboarding_shown_v1'),'1');
 }finally{t.close();}
});
