import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
test('the post-ready HTML loader and paced config identify the same versioned i18n script exactly once',()=>{
 const html=fs.readFileSync('index.html','utf8'),config=fs.readFileSync('js/config.js','utf8');
 const urls=x=>[...x.matchAll(/"js\/i18n\.js(?:\?v=[^"]+)?"(?=,)/g)].map(m=>m[0]);
 assert.equal(urls(html).length,1);assert.equal(urls(config).length,1);
 assert.deepEqual(urls(html),urls(config),'different URLs cause two independent language runtimes');
 assert.match(urls(html)[0],/criciuma-leksikon-pt1/);
 assert.match(html,/js\/config\.js\?v=[^"]*criciuma-leksikon-pt1/);
});
