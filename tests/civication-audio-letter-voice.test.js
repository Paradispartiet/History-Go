const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../js/Civication/ui/CivicationLifestoryUI.js"), "utf8");
const start = source.indexOf("  /** @type {any} */ let voiceSession = null;");
const end = source.indexOf("  function audioControlsHtml(", start);
assert.ok(start > 0 && end > start);

function setup({ dayActions = false, navigation = [] } = {}) {
  const clicks = [];
  const buttons = ["A", "B", "C"].map(letter => ({
    disabled: letter === "C",
    textContent: letter + ". Choice",
    hasAttribute(name) { return (name === "disabled" && this.disabled) || navigation.some(n => n.letter === letter && n.attribute === name); },
    getAttribute(name) {
      if (name === "data-lifestory-letter") return letter;
      if (name === "data-lifestory-audio-label") return navigation.find(n => n.letter === letter)?.label || null;
      if (name === "data-lifestory-scene") return dayActions ? null : "scene-1";
      if (name === "data-lifestory-choice") return dayActions ? null : letter;
      return null;
    },
    click() { clicks.push(letter); }
  }));
  const panel = { isConnected: true, getClientRects: () => [1],
    querySelectorAll: selector => dayActions && selector.includes(".civi-lifestory-scene") ? [] : buttons, querySelector: () => null };
  let recognition;
  let repeated = 0;
  let repeatArgs = [];
  let aborted = 0;
  let started = 0;
  class Recognition {
    constructor() { recognition = this; }
    start() { started++; }
    abort() { aborted++; }
  }
  const state = { rolle: "worker", dag: 1, fase: "morgen" };
  const context = {
    window: { SpeechRecognition: Recognition, setTimeout: () => 1, clearTimeout() {} },
    document: { visibilityState: "visible", body: { classList: { contains: () => false } } },
    state, getPanel: () => panel, stopStoryAudio() {}, updateAudioControls() {},
    audioEnabled: true, audioKey: "active", readStoryAudio(...args) { repeated++; repeatArgs = args.slice(1); }
  };
  const api = vm.runInNewContext("(function() {" + source.slice(start, end) +
    "; return {parseVoiceCommand, audioChoiceLetter, startVoiceInput, openHandsFreeAfterSpeech, voiceSceneKey, setHandsFree: value => { handsFreeEnabled = value; }}; })()", context);
  function listen() { api.startVoiceInput(panel); return recognition; }
  function answer(rec, ...words) {
    const result = words.map(transcript => ({transcript}));
    result.isFinal = true;
    rec.onresult({results: [result], resultIndex: 0});
  }
  return { api, listen, answer, clicks, state, panel, repeated: () => repeated, repeatArgs: () => repeatArgs, aborted: () => aborted, started: () => started, audioEnabled: () => context.audioEnabled };
}

test("single letters and exact Norwegian letter names work", () => {
  const { api } = setup();
  for (const [spoken, letter] of [["A","A"],["b.","B"],["C","C"],["be","B"],["se","C"],["alternativ d","D"],["Å","Å"]]) {
    assert.equal(api.parseVoiceCommand(spoken)?.letter, letter);
  }
  for (const spoken of ["B eller C","jeg tror B","", "2", "alternativ to"]) {
    assert.equal(api.parseVoiceCommand(spoken), null);
  }
  assert.equal(api.audioChoiceLetter(0), "A");
  assert.equal(api.audioChoiceLetter(2), "C");
});
test("a single spoken B uses the same click as a touch choice", () => {
  const s = setup();
  const rec = s.listen();
  s.answer(rec, "B", "be");
  assert.deepEqual(s.clicks, ["B"]);
  s.answer(rec, "A");
  assert.deepEqual(s.clicks, ["B"]);
  assert.equal(s.aborted(), 1);
});
test("ambiguous, disabled, missing and stale choices never click", () => {
  for (const words of [["A","B"],["C"],["D"],["jeg velger kanskje A"]]) {
    const s = setup();
    s.answer(s.listen(), ...words);
    assert.deepEqual(s.clicks, []);
  }
  const s = setup();
  const rec = s.listen();
  s.state.dag++;
  s.answer(rec, "A");
  assert.deepEqual(s.clicks, []);
});
test("repeat command is not a game choice", () => {
  const s = setup();
  s.answer(s.listen(), "gjenta");
  assert.equal(s.repeated(), 1);
  assert.deepEqual(s.repeatArgs(), [true, false]);
  s.answer(s.listen(), "gjenta alternativene");
  assert.equal(s.repeated(), 2);
  assert.deepEqual(s.repeatArgs(), [true, true]);
  assert.deepEqual(s.clicks, []);
});
test("letter attribute and visible label share the same position", () => {
  assert.match(source, /const letter = audioChoiceLetter\(index\)/);
  assert.match(source, /data-lifestory-letter=/);
  assert.match(source, /escapeHtml\(letter\) \+ "\. "/);
});

test("automatic microphone opens only after explicit hands-free opt-in and matching scene", () => {
  const s = setup();
  const key = s.api.voiceSceneKey(s.panel);
  s.api.openHandsFreeAfterSpeech(s.panel, key);
  assert.equal(s.started(), 0);
  s.api.setHandsFree(true);
  s.api.openHandsFreeAfterSpeech(s.panel, key);
  assert.equal(s.started(), 1);
  // An existing listening session cannot be restarted by a second completion.
  s.api.openHandsFreeAfterSpeech(s.panel, key);
  assert.equal(s.started(), 1);
  assert.equal(s.aborted(), 0);
  // Manual press while listening stops and disables hands-free.
  s.api.startVoiceInput(s.panel);
  assert.equal(s.aborted(), 1);
  s.api.openHandsFreeAfterSpeech(s.panel, key);
  assert.equal(s.started(), 1);
  assert.equal(s.aborted(), 1);
});

test("hands-free rejects an outdated scene or hidden surface", () => {
  const s = setup();
  s.api.setHandsFree(true);
  const key = s.api.voiceSceneKey(s.panel);
  s.state.dag++;
  s.api.openHandsFreeAfterSpeech(s.panel, key);
  s.panel.isConnected = false;
  s.api.openHandsFreeAfterSpeech(s.panel, s.api.voiceSceneKey(s.panel));
  assert.equal(s.started(), 0);
  assert.equal(s.aborted(), 0);
  assert.deepEqual(s.clicks, []);
});

test("day action uses existing enabled button and refuses blocked day rollover", () => {
  const s = setup({dayActions: true});
  s.answer(s.listen(), "B");
  assert.deepEqual(s.clicks, ["B"]);
  s.answer(s.listen(), "C");
  assert.deepEqual(s.clicks, ["B"]);
});

test("a changing day action cannot be selected by a stale recognition result", () => {
  const s = setup({dayActions: true});
  const rec = s.listen();
  s.panel.querySelectorAll = selector => [];
  s.answer(rec, "A");
  assert.deepEqual(s.clicks, []);
});

test("inbox audio labels only existing canonical actions, not document work", () => {
  const start = source.indexOf("  function syncInboxAudio(");
  const end = source.indexOf("  /** @param {HTMLElement} panel @param {HTMLElement} target */", start);
  assert.ok(start > 0 && end > start);
  const buttons = ["Svar ja", "Svar nei"].map(textContent => {
    const attrs = new Map();
    return {textContent, getAttribute: name => attrs.get(name) ?? null,
      setAttribute: (name, value) => attrs.set(name, value), hasAttribute: name => attrs.has(name)};
  });
  let selectorUsed = "";
  let controls = false;
  const panel = {
    querySelector(selector) {
      if (selector === ".civi-next-action-card") return {};
      if (selector === "[data-lifestory-audio-controls]") return controls ? {} : null;
      return null;
    },
    insertAdjacentHTML() { controls = true; },
    querySelectorAll(selector) { selectorUsed = selector; return buttons; }
  };
  const context = {audioSupported: () => true, voiceConstructor: () => true,
    audioControlsHtml: () => "controls", audioChoiceLetter: i => "ABC"[i],
    inboxAudioPanel: null, audioOwner: null, audioEnabled: false, pendingInboxAudio: null};
  const sync = vm.runInNewContext("(function() {" + source.slice(start, end) + "; return syncInboxAudio; })()", context);
  sync(panel);
  sync(panel);
  assert.deepEqual(buttons.map(b => b.textContent), ["A. Svar ja", "B. Svar nei"]);
  assert.equal(buttons[1].getAttribute("data-lifestory-letter"), "B");
  assert.match(selectorUsed, /data-civi-next-action-answer/);
  assert.doesNotMatch(selectorUsed, /data-civi-next-action-task/);
});

test("inbox delegates actual responses to the existing mail engine", () => {
  const inbox = fs.readFileSync(path.join(__dirname, "../js/Civication/ui/CivicationNextActionUI.js"), "utf8");
  assert.match(inbox, /CivicationAudio\?\.handleInboxAudioClick/);
  assert.match(inbox, /CivicationAudio\?\.syncInboxAudio/);
  assert.match(inbox, /CivicationMailEngine\.answerMail\(mailId, choiceId\)/);
});

test("voice cast prefers Norwegian voices, uses stable assignments and falls back safely", () => {
  const begin = source.indexOf("  function chooseStoryVoice(");
  const end = source.indexOf("  /** @param {HTMLElement} panel @param {HTMLElement} target */", begin);
  assert.ok(begin > 0 && end > begin);
  const pick = vm.runInNewContext("(function() {" + source.slice(begin, end) + "; return chooseStoryVoice; })()");
  const voices = [
    {lang:"en-US",voiceURI:"English",localService:true},
    {lang:"nb-NO",voiceURI:"A",localService:true},
    {lang:"nb-NO",voiceURI:"B",localService:true},
    {lang:"nn-NO",voiceURI:"C",localService:true}
  ];
  assert.equal(pick(voices, "").voiceURI, "A");
  const chosen = pick(voices, "kollega-1");
  assert.notEqual(chosen.voiceURI, "A");
  assert.equal(pick([...voices].reverse(), "kollega-1").voiceURI, chosen.voiceURI);
  assert.equal(pick([voices[1]], "kollega-1").voiceURI, "A");
  assert.equal(pick([voices[0]], "kollega-1"), null);
});
test("Bokmal narrator prefers local default voice and falls back to other Norwegian voices", () => {
  const begin = source.indexOf("  function chooseStoryVoice(");
  const end = source.indexOf("  /** @param {HTMLElement} panel @param {HTMLElement} target */", begin);
  const pick = vm.runInNewContext("(function() {" + source.slice(begin, end) + "; return chooseStoryVoice; })()");
  const voices = [
    {lang:"nn-NO",voiceURI:"A",localService:true,default:true},
    {lang:"no-NO",voiceURI:"B",localService:true,default:true},
    {lang:"nb-NO",voiceURI:"C",localService:false,default:true},
    {lang:"nb-NO",voiceURI:"D",localService:true,default:false},
    {lang:"nb-NO",voiceURI:"E",localService:true,default:true}
  ];
  assert.equal(pick(voices, "").voiceURI, "E");
  assert.equal(pick(voices.slice(0, 3), "").voiceURI, "C");
  assert.equal(pick(voices.slice(0, 2), "").voiceURI, "B");
  assert.equal(pick(voices.slice(0, 1), "").voiceURI, "A");
  assert.equal(pick([...voices].reverse(), "").voiceURI, "E");
  assert.equal(pick([], ""), null);
});
test("manual narrator choice cycles available Norwegian voices and keeps the cast distinct", () => {
  const begin = source.indexOf("  function chooseStoryVoice(");
  const end = source.indexOf("  /** @param {HTMLElement} panel @param {HTMLElement} target */", begin);
  const voices = [
    {lang:"nb-NO",voiceURI:"A",name:"Norsk A",localService:true},
    {lang:"nb-NO",voiceURI:"B",name:"Norsk B",localService:true},
    {lang:"en-US",voiceURI:"C",name:"English",localService:true}
  ];
  const context = {audioNarratorVoiceURI:"",window:{speechSynthesis:{getVoices:()=>voices}}};
  const api = vm.runInNewContext("(function() {" + source.slice(begin,end) + "; return {chooseStoryVoice,cycleNarratorVoice,narratorVoiceLabel}; })()", context);
  assert.equal(api.narratorVoiceLabel(), "Fortellerstemme: Automatisk");
  api.cycleNarratorVoice();
  assert.equal(context.audioNarratorVoiceURI,"A");
  api.cycleNarratorVoice();
  assert.equal(api.narratorVoiceLabel(),"Fortellerstemme: Norsk B");
  assert.equal(api.chooseStoryVoice(voices,"","B").voiceURI,"B");
  assert.equal(api.chooseStoryVoice(voices,"kollega","B").voiceURI,"A");
  assert.equal(api.chooseStoryVoice(voices,"","missing").voiceURI,"A");
  api.cycleNarratorVoice();
  assert.equal(context.audioNarratorVoiceURI,"");
});
test("rate preference is applied to speech without changing game choices", () => {
  assert.match(source, /const AUDIO_RATES = \[0\.75, 0\.95, 1\.15, 1\.35\]/);
  assert.match(source, /storyDelivery\(speaker, segment\.text, AUDIO_RATES\[audioRateIndex\], segment\.format\)/);
  assert.match(source, /utterance\.voice = voice/);
});

test("ambience uses known scene or calendar context, not invented weather", () => {
  const begin = source.indexOf("  function atmosphereProfile(");
  const end = source.indexOf("  function stopAtmosphere()", begin);
  assert.ok(begin > 0 && end > begin);
  const profile = vm.runInNewContext("(function() {" + source.slice(begin, end) + "; return atmosphereProfile; })()");
  assert.equal(profile("morgen", "").name, "Morgen");
  assert.equal(profile("natt", "").name, "Natt");
  assert.equal(profile("dag", "kafe").name, "Kafé");
  assert.equal(profile("dag", "kontor").name, "Arbeidsmiljø");
  assert.equal(profile("dag", "ukjent").name, "Dag");
  assert.equal(profile("kveld", "leilighet").name, "Hjemme");
  assert.equal(profile("morgen", "trikk").name, "Kollektivtransport");
  assert.equal(profile("morgen", "", "rommet_01_melding").fan, 58);
  assert.equal(profile("formiddag", "", "rommet_02_standard").fan, 42);
  assert.equal(profile("formiddag", "", "ukjent").name, "Dag");
  for (const [location, name] of [["renholdssone","Renholdssone"],["butikk","Butikk"],["bibliotek","Bibliotek"],["ovingsrom","Øvingsrom"],["pub","Pub"],["bakrom","Bakrom"]]) {
    assert.equal(profile("dag", location).name, name);
  }
  assert.equal(profile("morgen", "", "", "barnehageassistent", "overgang_01").name, "Garderobe");
  assert.equal(profile("morgen", "", "", "unknown", "overgang_01").name, "Morgen");
  assert.equal(profile("morgen", "hjem", "", "barnehageassistent", "overgang_01").name, "Hjemme");
});
test("environment sound is opt-in and stops before listening", () => {
  assert.match(source, /let atmosphereEnabled = false/);
  assert.match(source, /function stopStoryAudio\(\) \{\s*stopAtmosphere\(\)/);
  const begin = source.indexOf("  function startVoiceInput(");
  const end = source.indexOf("  const AUDIO_RATES", begin);
  const voiceCode = source.slice(begin, end);
  assert.ok(voiceCode.indexOf("stopStoryAudio();") < voiceCode.indexOf("recognition.start();"));
  assert.match(source, /if \(index >= segments.length\) \{\s*stopAtmosphere\(\)/);
});


test("explicit inbox handoff survives delayed mail loading but not cancellation or a new audio session", () => {
  const start = source.indexOf("  function syncInboxAudio(");
  const end = source.indexOf("  // Popup dismissal", start);
  const code = source.slice(start, end);
  for (const variant of ["normal", "close", "new-session", "hidden", "expired", "no-opt-in"]) {
    let ready = false;
    let visible = true;
    let played = 0;
    let now = 100;
    const panel = {
      querySelector(selector) {
        if (selector === ".civi-next-action-card") return ready ? {} : null;
        if (selector === "[data-lifestory-audio-controls]") return {};
        return null;
      },
      querySelectorAll() { return []; }
    };
    const context = {
      audioSupported: () => true, voiceConstructor: () => true,
      inboxAudioPanel: null, audioOwner: null, pendingInboxAudio: null,
      audioEnabled: variant !== "no-opt-in", voiceSession: null, audioGeneration: 5,
      audioKey: "", handsFreeEnabled: true,
      Date: { now: () => now }, voiceSurfaceActive: () => visible,
      stopVoiceInput() {}, stopStoryAudio() { context.audioGeneration++; },
      updateAudioControls() {}, syncAudioActions() { played++; }
    };
    const api = vm.runInNewContext("(function() {" + code + "; return {syncInboxAudio, closeInboxAudio}; })()", context);
    api.syncInboxAudio(panel, true);
    assert.equal(played, 0);
    if (variant === "close") api.closeInboxAudio();
    if (variant === "new-session") context.audioGeneration++;
    if (variant === "hidden") visible = false;
    if (variant === "expired") now += 16000;
    ready = true;
    api.syncInboxAudio(panel);
    assert.equal(played, variant === "normal" ? 1 : 0, variant);
    assert.equal(context.pendingInboxAudio, null, variant);
  }
});


test("spoken calendar markers follow the actual day, authored phase and role", () => {
  const start = source.indexOf("  function audioDayPhase(");
  const end = source.indexOf("  function readStoryAudio(", start);
  assert.ok(start > 0 && end > start);
  const marker = vm.runInNewContext("(function() {" + source.slice(start, end) + "; return audioDayPhase; })()");
  const morning = marker(7, "Morgen", "worker", false);
  assert.equal(morning.text, "Dag 7. Morgen.");
  assert.equal(marker(7, "Morgen", "worker", false).key, morning.key);
  assert.notEqual(marker(7, "Dag", "worker", false).key, morning.key);
  assert.notEqual(marker(8, "Morgen", "worker", false).key, morning.key);
  assert.notEqual(marker(7, "Morgen", "student", false).key, morning.key);
  assert.equal(marker(7, "Kveld", "worker", true).text, "Dag 7. Dagens oppsummering.");
  assert.equal(marker(0, "Morgen", "worker", false), null);
  assert.equal(marker(7, "", "worker", false), null);
  assert.match(source, /force \|\| marker\.key !== narratedDayPhaseKey/);
  assert.match(source, /if \(marker && segment === markerSegment\) narratedDayPhaseKey = marker\.key/);
});


test("navigation commands click only unique matching enabled existing actions", () => {
  const navigation = [
    {letter:"A", attribute:"data-lifestory-advance", label:"Fortsett dagen"},
    {letter:"B", attribute:"data-lifestory-next-day", label:"Start neste dag"},
    {letter:"C", attribute:"data-lifestory-next-action", label:"Åpne innboksen"}
  ];
  for (const [words, expected] of [["fortsett",["A"]],["neste dag",["B"]],["åpne innboksen",[]]]) {
    const s = setup({dayActions:true,navigation});
    s.answer(s.listen(), words);
    assert.deepEqual(s.clicks, expected);
  }
  const other = setup({dayActions:true,navigation:[{letter:"B",attribute:"data-lifestory-next-day",label:"Fortsett privatlivet"}]});
  other.answer(other.listen(), "neste dag");
  assert.deepEqual(other.clicks, []);
  const ambiguous = setup({dayActions:true,navigation});
  ambiguous.answer(ambiguous.listen(), "fortsett", "neste dag");
  assert.deepEqual(ambiguous.clicks, []);
  const duplicate = setup({dayActions:true,navigation:[{letter:"A",attribute:"data-lifestory-advance",label:"Fortsett dagen"},{letter:"B",attribute:"data-lifestory-advance",label:"Fortsett dagen"}]});
  duplicate.answer(duplicate.listen(),"fortsett");
  assert.deepEqual(duplicate.clicks, []);
  const scene = setup();
  scene.answer(scene.listen(),"fortsett");
  assert.deepEqual(scene.clicks, []);
});

test("pause disables narration and hands-free without choosing", () => {
  const s = setup();
  s.api.setHandsFree(true);
  s.answer(s.listen(), "pause");
  assert.equal(s.audioEnabled(), false);
  assert.deepEqual(s.clicks, []);
  s.api.openHandsFreeAfterSpeech(s.panel, s.api.voiceSceneKey(s.panel));
  assert.equal(s.started(), 1);
});


test("dedicated player keeps primary controls and microphone status distinct", () => {
  const begin = source.indexOf("  function audioControlsHtml(");
  const end = source.indexOf("  /** @param {HTMLElement} panel @param {string} [message] */", begin);
  const render = vm.runInNewContext("(function() {" + source.slice(begin, end) + "; return audioControlsHtml; })()", {
    audioSupported: () => true, voiceConstructor: () => true, atmosphereConstructor: () => true,
    audioEnabled: true, voiceSession: {}, handsFreeEnabled: true, voiceMessage: "Lytter",
    AUDIO_RATES: [0.95], audioRateIndex: 0, audioCastEnabled: true, atmosphereEnabled: false,
    atmosphereLevel: 1, escapeHtml: value => value, narratorVoiceLabel: () => "Fortellerstemme: Automatisk"
  });
  const html = render();
  assert.match(html, /<section class="civi-audio-player"/);
  assert.match(html, /data-lifestory-player-state>Mikrofon på/);
  assert.match(html, /data-lifestory-voice aria-pressed="true"/);
  assert.ok(html.indexOf("civi-audio-primary") < html.indexOf("civi-audio-settings"));
  assert.ok(html.includes("data-lifestory-voice-status"));
  assert.match(html, /opptil 12 sekunder/);
});


test("listening focus is reversible, view-only and retains a visible exit", () => {
  const start = source.indexOf("  function toggleListeningFocus(");
  const end = source.indexOf("  /** @param {HTMLElement} panel @param {string} [message] */", start);
  assert.ok(start > 0 && end > start);
  const toggle = vm.runInNewContext("(function() {" + source.slice(start, end) + "; return toggleListeningFocus; })()");
  const attributes = new Map();
  const button = {textContent:"Lyttemodus", setAttribute(name,value){ attributes.set(name,value); }};
  const panel = {querySelector: () => button, getAttribute: name => attributes.get(name), setAttribute: (name,value) => attributes.set(name,value)};
  toggle(panel);
  assert.equal(attributes.get("data-lifestory-listening"),"true");
  assert.equal(attributes.get("aria-pressed"),"true");
  assert.equal(button.textContent,"Vis hele Min dag");
  toggle(panel);
  assert.equal(attributes.get("data-lifestory-listening"),"false");
  assert.equal(button.textContent,"Lyttemodus");
  assert.match(source,/audioControlsHtml\(true, panel\.getAttribute\?\.\("data-lifestory-listening"\) === "true"\)/);
  const css = fs.readFileSync(path.join(__dirname,"../css/civi.css"),"utf8");
  assert.match(css,/\[data-lifestory-listening="true"\] > \.civi-lifestory-panels,/);
  assert.doesNotMatch(css,/\[data-lifestory-listening="true"\][^{}]*\.civi-lifestory-choice[^{}]*\{[^}]*display:\s*none/);
});


test("audio preferences restore only bounded presentation settings", () => {
  const start = source.indexOf("  const AUDIO_PREFS_KEY = ");
  const end = source.indexOf("  function atmosphereConstructor()", start);
  assert.ok(start > 0 && end > start);
  const stored = [];
  const context = { AUDIO_RATES: [0.75,0.95,1.15,1.35], ATMOSPHERE_LEVELS:[0.018,0.032,0.05],
    audioRateIndex:1,audioCastEnabled:true,atmosphereLevel:1, audioEnabled:false,handsFreeEnabled:false,audioNarratorVoiceURI:"",
    window: {localStorage:{getItem:()=>JSON.stringify({version:1,rate:3,cast:false,level:2,narrator:"voice-b",audioEnabled:true,handsFreeEnabled:true}),setItem:(key,value)=>stored.push([key,JSON.parse(value)])}}
  };
  const api = vm.runInNewContext("(function() {" + source.slice(start,end) + "; return {parseAudioPreferences,saveAudioPreferences}; })()", context);
  assert.equal(context.audioRateIndex,3);
  assert.equal(context.audioCastEnabled,false);
  assert.equal(context.atmosphereLevel,2);
  assert.equal(context.audioNarratorVoiceURI,"voice-b");
  assert.equal(context.audioEnabled,false);
  assert.equal(context.handsFreeEnabled,false);
  assert.equal(api.parseAudioPreferences("not json"),null);
  assert.equal(api.parseAudioPreferences('{"version":2}'),null);
  const defaults = api.parseAudioPreferences('{"version":1,"rate":-1,"cast":"false","level":99}');
  assert.equal(defaults.rate,1);
  assert.equal(defaults.cast,true);
  assert.equal(defaults.level,1);
  assert.equal(defaults.narrator,"");
  api.saveAudioPreferences();
  assert.deepEqual(stored,[["civication.audio.preferences.v1",{version:1,rate:3,cast:false,level:2,narrator:"voice-b"}]]);
});

test("narration spaces character speech and choices and cancels a pending pause", () => {
  const begin = source.indexOf("  function stopStoryAudio()");
  const end = source.indexOf("  // The inbox remains", begin);
  assert.ok(begin > 0 && end > begin);
  const spoken = [];
  const timers = new Map();
  let timerId = 0;
  let handsFreeStarts = 0;
  const gainTargets = [];
  const scene = {
    querySelector: selector => ({textContent: selector === "h3" ? "På kontoret" : "«Kan du komme inn?»"}),
    getAttribute: name => ({"data-lifestory-speaker": "kollega", "data-lifestory-audio-scene": "rommet_01_melding"})[name] || "true"
  };
  const panel = {querySelector: selector => selector === ".civi-lifestory-scene" ? scene : null};
  const buttons = ["A. Ja", "B. Nei"].map(textContent => ({
    textContent, querySelector: () => null, hasAttribute: () => false
  }));
  const context = {
    window: {
      Audio: class { constructor() { throw new Error("Renholder skal bruke oppleseren"); } },
      SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
      speechSynthesis: {speak: utterance => spoken.push(utterance), cancel() {}},
      setTimeout(callback, delay) { timers.set(++timerId, {callback, delay}); return timerId; },
      clearTimeout: id => timers.delete(id)
    },
    state: {rolle: "renholder"}, content: null, audioOwner: null, audioGeneration: 0, audioPauseTimer: 0,
    dayAdvancePending: false, continuing: false, inboxAudioPanel: null,
    audioUtterance: null, audioKey: "", audioResume: null, audioEnabled: true, voiceSession: null,
    atmosphereDucked: false, atmosphereLevel: 0, ATMOSPHERE_LEVELS: [0.04],
    atmosphereContext: {currentTime: 1},
    atmosphereGain: {gain: {cancelScheduledValues() {}, setTargetAtTime: value => gainTargets.push(value)}},
    handsFreeEnabled: true, audioCastEnabled: true, audioRateIndex: 0, AUDIO_RATES: [0.95],
    audioSupported: () => true, voiceSurfaceActive: () => true, voiceConstructor: () => true,
    voiceChoices: () => buttons, voiceSceneKey: () => "scene-1", voiceNavigationButton: () => null,
    audioNarratorVoiceURI: "",
    chooseStoryVoice: (_, speaker) => ({lang: "nb-NO", name: speaker || "forteller"}),
    startAtmosphere() {}, stopAtmosphere() {}, updateAudioControls() {},
    openHandsFreeAfterSpeech() { handsFreeStarts++; }
  };
  const api = vm.runInNewContext("(function() {" + source.slice(begin, end) +
    "; return {readStoryAudio, stopStoryAudio}; })()", context);
  function advance(expectedDelay) {
    const count = spoken.length;
    spoken.at(-1).onend();
    assert.equal(spoken.length, count);
    assert.equal(timers.size, 1);
    const [id, {callback, delay}] = timers.entries().next().value;
    assert.equal(delay, expectedDelay);
    timers.delete(id);
    callback();
  }

  api.readStoryAudio(panel);
  assert.equal(spoken.at(-1).voice.name, "forteller");
  advance(320);
  assert.equal(spoken.at(-1).voice.name, "kollega");
  assert.notEqual(spoken.at(-1).rate, 0.95);
  assert.notEqual(spoken.at(-1).pitch, 1);
  advance(600);
  assert.equal(spoken.at(-1).voice.name, "forteller");
  assert.equal(spoken.at(-1).text, "Alternativer.");
  assert.deepEqual(gainTargets, [0.01]);
  advance(380);
  assert.equal(spoken.at(-1).text, "Alternativ A. Ja");
  assert.equal(spoken.at(-1).rate, 0.95);
  assert.equal(spoken.at(-1).pitch, 1);
  advance(380);
  assert.equal(spoken.at(-1).text, "Alternativ B. Nei");
  assert.equal(handsFreeStarts, 0);
  advance(420);
  spoken.at(-1).onend();
  assert.equal(handsFreeStarts, 1);

  api.readStoryAudio(panel, true);
  spoken.at(-1).onend();
  const pending = timers.values().next().value;
  const count = spoken.length;
  api.stopStoryAudio();
  assert.equal(timers.size, 0);
  pending.callback();
  assert.equal(spoken.length, count);
  assert.equal(handsFreeStarts, 1);

  context.audioCastEnabled = false;
  api.readStoryAudio(panel, true);
  advance(240);
  assert.equal(spoken.at(-1).voice.name, "forteller");
  assert.equal(spoken.at(-1).rate, 0.95);
  assert.equal(spoken.at(-1).pitch, 1);
  api.readStoryAudio(panel, true, true);
  assert.equal(spoken.at(-1).text, "Alternativer.");
  advance(380);
  assert.equal(spoken.at(-1).text, "Alternativ A. Ja");
  advance(380);
  assert.equal(spoken.at(-1).text, "Alternativ B. Nei");
  const consequence = {textContent: "Kari fordeler rommene på nytt."};
  panel.querySelector = selector => selector === ".civi-lifestory-konsekvens > p" ? consequence : null;
  api.readStoryAudio(panel, true);
  assert.equal(spoken.at(-1).text, "Konsekvens. Kari fordeler rommene på nytt.");
  // A stopped utterance is repeated; a completed one is not.
  panel.querySelector = selector => selector === ".civi-lifestory-scene" ? scene : null;
  api.readStoryAudio(panel, true);
  advance(240);
  const interrupted = spoken.at(-1);
  api.stopStoryAudio();
  interrupted.onend();
  api.readStoryAudio(panel, true, false, true);
  assert.equal(spoken.at(-1).text, "Kan du komme inn?");
  spoken.at(-1).onend();
  api.stopStoryAudio();
  api.readStoryAudio(panel, true, false, true);
  assert.equal(spoken.at(-1).text, "Alternativer.");
  api.stopStoryAudio();
  api.readStoryAudio(panel, true);
  assert.equal(spoken.at(-1).text, "På kontoret");
  advance(240);
  api.stopStoryAudio();
  context.state.dag = 2;
  api.readStoryAudio(panel, true, false, true);
  assert.equal(spoken.at(-1).text, "På kontoret");
  api.stopStoryAudio();
  const beforeTransition = spoken.length;
  context.dayAdvancePending = true;
  api.readStoryAudio(panel, true);
  assert.equal(spoken.length, beforeTransition);
  context.dayAdvancePending = false;
  context.continuing = true;
  api.readStoryAudio(panel, true);
  assert.equal(spoken.length, beforeTransition);
  context.continuing = false;
  api.readStoryAudio(panel, true);
  assert.equal(spoken.length, beforeTransition + 1);
  assert.equal(spoken.at(-1).text, "På kontoret");
});

test("day and chapter handoff retires old audio but preserves explicit listening opt-in", () => {
  const begin = source.indexOf("  function pauseNarrationForStoryTransition(");
  const end = source.indexOf("  function stopStoryAudio()", begin);
  assert.ok(begin > 0 && end > begin);
  const panel = {};
  let micStops = 0, speechStops = 0;
  const context = {audioOwner:panel, audioEnabled:true, handsFreeEnabled:true, audioKey:"old",
    audioResume:{key:"old",index:2}, getPanel:()=>panel,
    stopVoiceInput:()=>{micStops++;}, stopStoryAudio:()=>{speechStops++;}};
  const pause = vm.runInNewContext(source.slice(begin,end) + "; pauseNarrationForStoryTransition", context);
  pause();
  assert.equal(micStops,1);
  assert.equal(speechStops,1);
  assert.equal(context.audioKey,"");
  assert.equal(context.audioResume,null);
  assert.equal(context.audioEnabled,true);
  assert.equal(context.handsFreeEnabled,true);
  context.audioOwner = {};
  pause();
  assert.equal(speechStops,1);
  assert.match(source, /dayAdvancePending = true;\s*pauseNarrationForStoryTransition\(\)/);
  assert.match(source, /continuing = true;\s*pauseNarrationForStoryTransition\(\)/);
});
test("pronunciation preference is limited to standalone words in speech", () => {
  const begin = source.indexOf("  function storySpeechText(");
  const end = source.indexOf("  /** @param {string} speaker", begin);
  assert.ok(begin > 0 && end > begin);
  const speech = vm.runInNewContext(source.slice(begin, end) + "; storySpeechText");
  assert.equal(speech("Lukt, lukt. En lukt!"), "Lokt, lokt. En lokt!");
  assert.equal(speech("Lukten, lukten, luktfri, frukt, ålukt, lukt2, LUKT"), "Lokten, lokten, luktfri, frukt, ålukt, lukt2, LUKT");
  assert.equal(speech("A. Velg lukt"), "A. Velg lokt");
  assert.match(source, /new window\.SpeechSynthesisUtterance\(storySpeechText\(segment\.text\)\)/);
});
test("dramatised scenes separate authored single quotes from narration without inventing dialogue", () => {
  const begin = source.indexOf("  function storySpeechSegments(");
  const end = source.indexOf("  /** @param {HTMLElement} panel", begin);
  const split = vm.runInNewContext(source.slice(begin, end) + "; storySpeechSegments");
  const text = "Kari ringer: «Kan du ta tredje etasje?» Du ser på lista.";
  const segments = split(text, "driftsleder", "telefon", [{id:"driftsleder",navn:"Kari"}]);
  assert.deepEqual(Array.from(segments, s => [s.text, s.speaker]), [
    ["Kari ringer:", ""], ["Kan du ta tredje etasje?", "driftsleder"], ["Du ser på lista.", ""]
  ]);
  for (const text of ["Kari ber om hjelp.", "Kari sier «Hei», og Ole svarer «Ja».", "Kari sier «Hei.", "Du ser ordet » på arket."]) {
    assert.equal(split(text, "driftsleder", "samtale").length, 1);
    assert.equal(split(text, "driftsleder", "samtale")[0].speaker, "");
    assert.equal(split(text, "driftsleder", "samtale")[0].text, text);
  }
  assert.equal(split(text, "", "telefon", "")[0].speaker, "");
  assert.equal(split(text, "driftsleder", "", "")[0].speaker, "");
  assert.doesNotMatch(source, /new window\.Audio\(|renholderPilotClip|playStoryClip|storyClip/);
});
test("multiple explicit named speakers use their own authored role identifiers", () => {
  const begin = source.indexOf("  function storySpeechSegments(");
  const end = source.indexOf("  /** @param {HTMLElement} panel", begin);
  const split = vm.runInNewContext(source.slice(begin, end) + "; storySpeechSegments");
  const cast = [{id:"erfaren_assistent",navn:"Kari, erfaren assistent"}, {id:"forelder_samir",navn:"Samir, forelder"}];
  const text = "Samir står i garderoben med jakken halvveis på. Noah holder hardt rundt hånden hans. Kari peker inn mot frokosten: «Vi må få resten videre.» Samir ser på deg: «Kan du være den som tar imot ham i dag?»";
  const parts = split(text, "forelder_samir", "samtale", cast);
  assert.deepEqual(Array.from(parts, part => part.speaker), ["", "erfaren_assistent", "", "forelder_samir"]);
  assert.equal(parts[1].text, "Vi må få resten videre.");
  assert.equal(parts[3].text, "Kan du være den som tar imot ham i dag?");
  assert.equal(split(text, "forelder_samir", "samtale", cast.slice(1))[0].text, text);
  assert.equal(split(text, "forelder_samir", "samtale", [...cast, {id:"another",navn:"Kari, vikar"}])[0].speaker, "");
  assert.equal(split("Kari sier: «Hei.» Du leser ordet «ja».", "forelder_samir", "samtale", cast).length, 1);
  assert.equal(split("Kari sier: «Hei.»", "forelder_samir", "samtale", cast)[1].speaker, "erfaren_assistent");
  assert.equal(split("Ole sier: «Hei.»", "forelder_samir", "samtale", cast)[0].speaker, "");
});
test("dialogue transitions are short while decision pauses and selected rates remain intact", () => {
  const begin = source.indexOf("  function storyPause(");
  const end = source.indexOf("  // Resolve explicit names", begin);
  const pause = vm.runInNewContext(source.slice(begin, end) + "; storyPause");
  assert.equal(pause({speaker:""}, {speaker:"kari",pauseBefore:240}, true), 320);
  assert.equal(pause({speaker:"kari"}, {speaker:"",pauseBefore:240}, true), 320);
  assert.equal(pause({speaker:"kari"}, {speaker:"",pauseBefore:240}, false), 240);
  assert.equal(pause({speaker:"kari"}, {speaker:"",pauseBefore:600}, true), 600);
  assert.equal(pause({speaker:""}, {speaker:"",pauseBefore:380}, true), 380);
  assert.equal(pause({speaker:""}, {speaker:""}, false), 240);
});
test("phone dialogue is read faster than a letter from the same sender", () => {
  const begin = source.indexOf("  function storyDelivery(");
  const end = source.indexOf("  /** @param {HTMLElement} panel", begin);
  const delivery = vm.runInNewContext(source.slice(begin, end) + "; storyDelivery");
  assert.ok(delivery("kollega", "Hei.", 0.95, "telefon").rate > delivery("kollega", "Hei.", 0.95, "brev").rate);
  assert.equal(delivery("", "Hei.", 0.95, "telefon").rate, 0.95);
});

test("Renholder pilot cues play in two short vibration pulses or a door and three steps", () => {
  const begin = source.indexOf("  function createRenholderCue(");
  const end = source.indexOf("  /** @param {HTMLElement} panel", begin);
  const cue = vm.runInNewContext(source.slice(begin, end) + "; createRenholderCue");
  const ctx = {sampleRate: 8000, createBuffer: (_, length) => {
    const samples = new Float32Array(length);
    return {getChannelData: () => samples};
  }};
  const runs = id => {
    const samples = cue(ctx, id).getChannelData(0);
    return samples.reduce((count, value, i) => count + (value && !samples[i - 1] ? 1 : 0), 0);
  };
  assert.equal(runs("rommet_01_melding"), 2);
  assert.equal(runs("tidsvindu_01_telefon"), 2);
  assert.equal(runs("rommet_02_standard"), 4);
  assert.equal(cue(ctx, "unknown"), null);
});
