import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = name => fs.readFileSync(new URL("../" + name, import.meta.url), "utf8");
const controller = read("js/ui/profile-card.js");
const home = read("index.html");
const profile = read("profile.html");
const mini = read("js/ui/mini-profile.js");
const css = read("css/profile-card.css");

function setup() {
  class Target {
    constructor() { this.events = {}; this.attrs = {}; this.open = false; this.focused = false; this.children = []; this.style = {setProperty: (k,v) => this.attrs[k] = v}; }
    addEventListener(k, cb) { (this.events[k] ||= []).push(cb); }
    dispatchEvent(e) { return this.emit(e.type, e); }
    emit(k, e = {}) { for (const fn of this.events[k] || []) fn(e); }
    setAttribute(k,v) { this.attrs[k] = v; }
    appendChild(element) { this.children.push(element); element.parent = this; }
    remove() { this.parent.children = this.parent.children.filter(x => x !== this); }
    showModal() { this.open = true; }
    close() { this.open = false; }
    focus() { this.focused = true; }
    getBoundingClientRect() { return {bottom: 60, right: 350, left: 8, top: 68, width: 350, height: 600}; }
    querySelector() { return null; }
    querySelectorAll() { return []; }
  }
  const nodes = Object.fromEntries(["miniProfile","hgProfileCard","hgProfileCardContent","hgProfileCardClose"].map(k => [k,new Target()]));
  const location = {href: "https://history.example/index.html#/map", pathname:"/index.html", search: "", hash: "#/map", assign: href => {location.assigned = href;}};
  const window = new Target();
  Object.assign(window, {innerWidth:390,innerHeight:844,HGUserProfile:{applyProfileToDom: () => window.updated = true}});
  const history = {state:{router:"map"}, stack:[], pushState(state,unused,url) {this.stack.push(this.state); this.state = state; assert.equal(url, location.href);},back(){this.state=this.stack.pop();window.emit("popstate");}};
  const document = {getElementById: id => nodes[id], createElement: () => {
    const frame = new Target();
    frame.contentDocument = new Target();
    frame.contentWindow = {location: {href: "https://history.example/profile.html?view=profile-card"}};
    return frame;
  }};
  vm.runInNewContext(controller,{window,document,location,history,URL,Event:class{constructor(type){this.type=type}}});
  return {window,nodes,history,location};
}

test("home keeps canonical anchor fallback and one dialog mount", () => {
  assert.match(home, /id="miniProfile"[^>]+href="profile.html"[^>]+aria-controls="hgProfileCard"/);
  assert.equal(home.match(/<dialog id="hgProfileCard"/g).length, 1);
  assert.match(home, /src="js\/ui\/profile-card\.js/);
  assert.match(mini, /HGProfileCard\?\.open/);
});
test("embedded document retains all seven profile tabs, auth and canonical runtime", () => {
  assert.equal((profile.match(/role="tab" aria-selected=/g)||[]).length,7);
  assert.match(profile,/require-login\.js/);
  assert.match(profile,/js\/profile\.js/);
  assert.match(profile,/window\.parent\.location\.origin === location\.origin/);
  assert.match(profile,/target\.target = "_top"/);
  assert.match(css,/html\.hg-profile-card-embedded \.profile-page \.site-footer/);
});
test("open and close preserve home URL, router state, profile and focus", () => {
  const {window,nodes,history,location} = setup();
  assert.equal(window.HGProfileCard.open(),true);
  assert.equal(nodes.hgProfileCard.open,true);
  assert.equal(history.state.router,"map");
  assert.equal(history.state.hgProfileCardOpen,true);
  assert.equal(nodes.miniProfile.attrs["aria-expanded"],"true");
  assert.equal(nodes.hgProfileCardContent.children[0].src,"profile.html?view=profile-card");
  assert.equal(window.HGProfileCard.open(),true);
  assert.equal(nodes.hgProfileCardContent.children.length,1);
  window.HGProfileCard.close();
  assert.equal(nodes.hgProfileCard.open,false);
  assert.equal(nodes.hgProfileCardContent.children.length,0);
  assert.equal(history.state.hgProfileCardOpen,undefined);
  assert.equal(nodes.miniProfile.focused,true);
  assert.equal(window.updated,true);
  assert.equal(location.href,"https://history.example/index.html#/map");
});
test("history back/forward restores only the profile card", () => {
  const {window,nodes,history} = setup();
  window.HGProfileCard.open();
  const openState=history.state;
  history.back();
  assert.equal(nodes.hgProfileCard.open,false);
  history.state=openState;
  window.emit("popstate");
  assert.equal(nodes.hgProfileCard.open,true);
  assert.equal(nodes.hgProfileCardContent.children.length,1);
});
test("ordinary clicks open; modified clicks keep native full-page behaviour", () => {
  const {window,nodes} = setup();
  let prevented=false;
  nodes.miniProfile.emit("click",{metaKey:true,preventDefault:()=>prevented=true});
  assert.equal(prevented,false);
  nodes.miniProfile.emit("click",{button:0,preventDefault:()=>prevented=true,stopImmediatePropagation(){}});
  assert.equal(prevented,true);
  assert.equal(nodes.hgProfileCard.open,true);
});
test("escape from embedded page and profile-session expiry", () => {
  const {window,nodes,location} = setup();
  window.HGProfileCard.open();
  let frame=nodes.hgProfileCardContent.children[0];
  frame.emit("load");
  frame.contentDocument.emit("keydown",{key:"Escape",preventDefault(){}});
  assert.equal(nodes.hgProfileCard.open,false);
  window.HGProfileCard.open();
  frame=nodes.hgProfileCardContent.children[0];
  frame.contentWindow.location.href="https://history.example/login.html?next=/profile.html";
  frame.emit("load");
  assert.equal(new URL(location.assigned).searchParams.get("next"),"/index.html#/map");
});
test("mobile and reduced-motion styles are scoped to card presentation",()=>{
  assert.match(css,/max-width: 760px/);
  assert.match(css,/prefers-reduced-motion/);
  assert.match(css,/\.hg-profile-card-frame/);
  assert.match(css,/\.profile-page\.map-only \.profile-tabs/);
});

test("tablet card alignment stays inside horizontal viewport",()=>{
  const {window,nodes}=setup();
  window.innerWidth=768;
  window.HGProfileCard.open();
  assert.equal(nodes.hgProfileCard.attrs["--hg-card-right"],"40px");
  assert.equal(768-720-40,8);
});

test("Escape belongs to an inner profile modal before the outer card",()=>{
  const {window,nodes}=setup();
  window.HGProfileCard.open();
  const frame=nodes.hgProfileCardContent.children[0];
  frame.emit("load");
  frame.contentDocument.querySelector=()=>({open:true});
  frame.contentDocument.emit("keydown",{key:"Escape",preventDefault(){throw Error("inner native dialog owns Escape");}});
  assert.equal(nodes.hgProfileCard.open,true);
  frame.contentDocument.querySelector=()=>null;
  frame.contentDocument.querySelectorAll=()=>[{getClientRects:()=>[{}]}];
  frame.contentDocument.emit("keydown",{key:"Escape",preventDefault(){throw Error("inner custom dialog owns Escape");}});
  assert.equal(nodes.hgProfileCard.open,true);
});
test("scripted collection navigation goes to owning tab only in validated embed",()=>{
  const personal=read("js/ui/personal-collection-v1.js");
  const body=personal.slice(personal.indexOf("  function navigateCollectionDestination("),personal.indexOf("  function openCollectedObject("));
  for(const embedded of [true,false]) {
    const global={location:{origin:"https://history.example",href:"https://history.example/profile.html"},parent:{location:{origin:"https://history.example",assign(href){this.assigned=href;}}}};
    const document={documentElement:{classList:{contains:()=>embedded}}};
    const target="https://aha.example/?source=historygo";
    vm.runInNewContext(body+"navigateCollectionDestination("+JSON.stringify(target)+")",{global,document,URL});
    assert.equal(embedded?global.parent.location.assigned:global.location.href,target);
    if(!embedded) assert.equal(global.parent.location.assigned,undefined);
  }
  assert.match(personal,/navigateCollectionDestination\(AHA_URL\)/);
  assert.match(personal,/navigateCollectionDestination\(`index\.html\?collectionPlace=/);
});
