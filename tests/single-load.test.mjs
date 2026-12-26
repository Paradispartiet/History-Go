import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const source=fs.readFileSync(process.env.HG_APP_SOURCE||'js/app.js','utf8');
test('Social Meet profile bridge loads exactly once before Møtes UI, and later refreshes the already-installed bridge without blocking boot',()=>{
 const loads=[...source.matchAll(/loadScriptOnce\("js\/social\/HGSocialMeetProfileBridge\.js\?[^"]+"\)/g)];
 assert.equal(loads.length,1,'same script with older query must not be downloaded and executed again');
 assert(source.indexOf(loads[0][0])<source.indexOf('loadHGSpotmeetingUI'));
 assert.match(source,/loadProfileIdentity[\s\S]*refreshSocialMeetProfileAfterIdentity[\s\S]*bridge\?\.render\?\.\(\)/);
 assert.match(source,/bridge\?\.backendConfigured\?\.\(\)[\s\S]*Promise\.resolve\(bridge\.refresh\?\.\(\)\)\.catch/);
});
