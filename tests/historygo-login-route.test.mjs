import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const read = name => fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const bridge = read('js/aha.js');
const profile = read('js/profile.js');
const profileHtml = read('profile.html');
const loginHtml = read('login.html');
const handler = profile.match(/btnOpenAHA\?\.addEventListener\("click", \(event\) => \{([\s\S]*?)\n    \}\);/);
assert.ok(handler, 'real profile login handler exists');

function fixture(href, withBridge = true) {
  const initial = new URL(href);
  const destinations = [];
  const location = {
    pathname: initial.pathname, search: initial.search, hash: initial.hash,
    get href() { return initial.href; },
    set href(value) { destinations.push(value); }
  };
  const events = [];
  const button = { addEventListener(type, fn) { assert.equal(type, 'click'); events.push(fn); } };
  const window = { location };
  const context = vm.createContext({ window, document: { currentScript: { getAttribute: () => '1' }, getElementById: () => button }, URL });
  if (withBridge) vm.runInContext(bridge, context);
  context.btnOpenAHA = button;
  const addProfileHandler = () => vm.runInContext(handler[0], context);
  const addBridgeHandler = () => vm.runInContext('bindHistoryGoAhaButtons()', context);
  const click = () => { const event = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {} }; events.forEach(fn => fn(event)); };
  return { window, destinations, click, addProfileHandler, addBridgeHandler };
}
const source = 'https://paradispartiet.github.io/History-Go/profile.html?tab=collection#saved';
function validate(dest, origin = 'https://paradispartiet.github.io') {
  assert.equal(dest.length, 1, 'only one navigation');
  const url = new URL(dest[0]);
  assert.equal(url.origin, origin);
  assert.equal(url.pathname, '/History-Go/login.html');
  assert.equal(url.searchParams.get('next'), '/History-Go/profile.html?tab=collection#saved');
}
test('bridge opens local shared-account login and preserves origin, path, query and hash', () => {
  const f = fixture(source);
  f.window.HistoryGoAHAAuth.openAhaLogin();
  validate(f.destinations);
});
test('guest profile with bridge first navigates once', () => {
  const f = fixture(source);
  f.addBridgeHandler(); f.addProfileHandler(); f.click();
  validate(f.destinations);
});
test('guest profile with profile handler first navigates once', () => {
  const f = fixture(source);
  f.addProfileHandler(); f.addBridgeHandler(); f.click();
  validate(f.destinations);
});
test('profile fallback works with bridge missing and preserves return', () => {
  const f = fixture(source, false);
  f.addProfileHandler(); f.click();
  validate(f.destinations);
});
test('explicit AHA management link uses canonical reachable site; script URLs renewed', () => {
  const f = fixture(source);
  assert.equal(f.window.HistoryGoAHAAuth.appUrl, 'https://echonetaha.github.io/AHA-EchoNet/');
  assert.match(loginHtml, /href="https:\/\/echonetaha\.github\.io\/AHA-EchoNet\/\?auth=login&amp;source=historygo"/);
  assert.match(profileHtml, /src="js\/aha\.js\?v=20261225-login-route1"/);
  assert.match(profileHtml, /src="js\/profile\.js\?v=20261225-login-route1-20270102-portrait-rights1"/);
  assert.match(loginHtml, /src="js\/aha\.js\?v=20261225-login-route1"/);
  assert.doesNotMatch(bridge + profile + loginHtml, /paradispartiet\.github\.io\/AHA-EchoNet/);
});
