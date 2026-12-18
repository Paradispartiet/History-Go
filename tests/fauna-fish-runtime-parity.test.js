const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
const stable = value => Array.isArray(value) ? value.map(stable) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
test("Finn Fauna runtime includes all manifest rows exactly once", () => {
 const manifest = read("data/natur/fauna/manifest.json");
 const expand = values => values.flatMap(row => row.kind === "emne_pack" ? expand(row.items) : [row]);
 const source = expand(manifest.files.flatMap(file => {
  const data = read("data/natur/fauna/" + file);
  return Array.isArray(data) ? data : Array.isArray(data.fauna) ? data.fauna : data.id || data.place_id ? [data] : [];
 }));
 const canonical = new Map();
 for (const row of source) if (row.id && !canonical.has(String(row.id).trim())) canonical.set(String(row.id).trim(), row);
 const files = read("data/runtime/nature-all.json").groups.fauna;
 const actual = files.flatMap(file => read(file));
 assert.ok(actual.every(row => row.kind !== "emne_pack"), "Fauna runtime must contain flat species rows");
 assert.equal(new Set(actual.map(row => String(row.id).trim())).size, actual.length);
 assert.deepEqual(actual.map(row => String(row.id).trim()), [...canonical.keys()]);
 for (const row of actual) assert.deepEqual(stable(row), stable(canonical.get(String(row.id).trim())));
});
test("Pulse 6 fish remain individually available in nature runtime", () => {
 const source = read("data/natur/fauna/fisk_norske_vann_pulje6.json");
 const runtime = read("data/runtime/nature-all.json").groups.fauna.flatMap(read);
 for (const row of source) {
  const matches = runtime.filter(x => x.id === row.id);
  assert.equal(matches.length, 1, row.id);
  assert.equal(matches[0].latin, row.latin);
  assert.equal(matches[0].taxonomy.artskart_taxon_id, row.taxonomy.artskart_taxon_id);
 }
});

test("All fish profiles match canonical runtime IDs and scientific names", () => {
 const vm = require("node:vm");
 const js = fs.readFileSync("js/ui/nature-explorer.js","utf8");
 const start = js.indexOf("const faunaFactProfiles=");
 const end = js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0 && end>start);
 const profiles = vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 const fishClasses = new Set(["Actinopterygii","Elasmobranchii","Holocephali","Myxini","Petromyzontida","Cephalaspidomorphi","Hyperoartia"]);
 const fish=read("data/runtime/nature-all.json").groups.fauna.flatMap(read)
  .flatMap(row=>row.kind==="emne_pack"?row.items:[row]).filter(row=>fishClasses.has(row.taxonomy?.klasse));
 const ids=fish.map(row=>row.id);
 assert.equal(ids.length,new Set(ids).size);
 assert.ok(ids.length>=159);
 assert.deepEqual(Object.keys(profiles).sort(),ids.slice().sort());
 const declarations=[...js.slice(start,end).matchAll(/(?:^|\n)\s*"?((?:emne_fauna_)[a-z_]+)"?\s*:\s*\{/g)].map(m=>m[1]);
 assert.equal(declarations.length,new Set(declarations).size);
 for(const row of fish){
  const p=profiles[row.id];
  assert.equal(p.latin,row.latin||row.taxonomy?.latin_navn,row.id);
  assert.ok(typeof p.distribution==="string"&&p.distribution.trim().length,row.id);
  assert.match(p.distributionSource,/^https:\/\//);
 }
});


test("Brungylte distribution preserves geographical evidence and uncertainty", () => {
 const vm = require("node:vm");
 const js = fs.readFileSync("js/ui/nature-explorer.js","utf8");
 const start = js.indexOf("const faunaFactProfiles=");
 const end = js.indexOf("\nfunction factLink",start);
 const p = vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;").emne_fauna_brungylte;
 assert.equal(p.latin,"Acantholabrus palloni");
 for (const term of ["Gabon","Midt-Norge","Skagerrak","tyder på","dårlig kartlagt"]) assert.ok(p.distribution.includes(term),term);
 assert.equal(p.distributionSource,"https://pmc.ncbi.nlm.nih.gov/articles/PMC6225840/");
 assert.match(p.distributionSourceLabel,/PeerJ/);
 assert.match(p.distributionSource2,/naturalis\.nl/);
 assert.match(p.reproduction,/ikke tilstrekkelig belegg/);
 assert.equal(p.redlist.code,"LC");
 assert.equal(p.redlist.year,2021);
 assert.equal(p.lifespan,undefined);
});


test("Phase 81 fish refinements retain species-specific evidence", () => {
 const vm = require("node:vm");
 const js = fs.readFileSync("js/ui/nature-explorer.js","utf8");
 const start = js.indexOf("const faunaFactProfiles=");
 const end = js.indexOf("\nfunction factLink",start);
 const p = vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.match(p.emne_fauna_hornkvabbe.diet,/Algeføde/);
 assert.match(p.emne_fauna_hornkvabbe.dietSource,/id=109438$/);
 assert.match(p.emne_fauna_nebbskate.distribution,/Murmanskkysten/);
 assert.match(p.emne_fauna_nebbskate.distribution,/30–550/);
 assert.equal(p.emne_fauna_nebbskate.distributionSource,p.emne_fauna_nebbskate.redlist.source);
 assert.equal(p.emne_fauna_nebbskate.distributionSource2,"https://snl.no/nebbskate");
 assert.match(p.emne_fauna_rosa_aalebrosme.size,/Maksimalt rapportert/);
 assert.match(p.emne_fauna_rosa_aalebrosme.size,/52,7 cm standardlengde/);
 assert.match(p.emne_fauna_rosa_aalebrosme.sizeSource,/sfi-cybium\.fr/);
 assert.match(p.emne_fauna_rosa_aalebrosme.reproduction,/1 000 egg/);
 assert.match(p.emne_fauna_rosa_aalebrosme.reproductionSourceLabel,/1997/);
 assert.match(p.emne_fauna_rosa_aalebrosme.reproduction,/ikke direkte observert gyting/);
 assert.match(p.emne_fauna_svart_ringbuk.reproduction,/juni til september.*435 egg.*4 mm/);
 assert.match(p.emne_fauna_rosa_aalebrosme.distribution,/mudderbunn/);
 for (const id of ["hornkvabbe","nebbskate","rosa_aalebrosme","svart_ringbuk"]) assert.equal(p["emne_fauna_"+id].lifespan,undefined);
});


test("Phase 84 uses the original age study and exact redlist assessment", () => {
 const vm = require("node:vm");
 const js = fs.readFileSync("js/ui/nature-explorer.js","utf8");
 const start = js.indexOf("const faunaFactProfiles=");
 const end = js.indexOf("\nfunction factLink",start);
 const p = vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_arktisk_aalebrosme.lifespanSource,"https://doi.org/10.1007/s00300-011-1011-4");
 assert.match(p.emne_fauna_arktisk_aalebrosme.lifespan,/33 år/);
 assert.equal(p.emne_fauna_skjellaalebrosme.lifespanSource,"https://doi.org/10.1007/s00300-011-1011-4");
 assert.match(p.emne_fauna_skjellaalebrosme.lifespan,/21 år/);
 assert.equal(p.emne_fauna_blek_aalebrosme.redlist.source,"https://lister.artsdatabanken.no/rodlisteforarter/2021/26324");
 assert.equal(p.emne_fauna_blek_aalebrosme.redlist.area,"Norge");
 assert.equal(p.emne_fauna_blek_aalebrosme.redlist.code,"LC");
 assert.equal(p.emne_fauna_blek_aalebrosme.dietSource,"https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/nsr_taxon.php?cat=TAB_DESCRIPTION&id=109458");
 assert.match(p.emne_fauna_blek_aalebrosme.diet,/slangestjerner.*tanglopper/);
});


test("Phase 86 retains source-qualified eelpout and hookear sculpin evidence", () => {
 const vm = require("node:vm");
 const js = fs.readFileSync("js/ui/nature-explorer.js","utf8");
 const start = js.indexOf("const faunaFactProfiles=");
 const end = js.indexOf("\nfunction factLink",start);
 const p = vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_halvnaken_aalebrosme.redlist.source,"https://lister.artsdatabanken.no/rodlisteforarter/2021/14950");
 assert.equal(p.emne_fauna_halvnaken_aalebrosme.redlist.code,"LC");
 assert.equal(p.emne_fauna_sorlig_aalebrosme.lifespanSource,"https://doi.org/10.1080/17451000510018926");
 assert.equal(p.emne_fauna_sorlig_aalebrosme.reproductionSource,"https://doi.org/10.1080/17451000510018926");
 for(const term of ["Oslofjorden i 1981","11 cm totallengde","3–5 år","20–40 egg","5,4 mm","undersøkte bestanden"]) assert.ok(p.emne_fauna_sorlig_aalebrosme.reproduction.includes(term),term);
 assert.equal(p.emne_fauna_krokulke.size,"Opptil 15 cm");
 assert.equal(p.emne_fauna_krokulke.sizeSource,"https://www.fishbase.se/summary/Artediellus-atlanticus.html");
});


test("Phase 88 retains regional age and life-stage feeding evidence for pricklebacks", () => {
 const vm = require("node:vm");
 const js = fs.readFileSync("js/ui/nature-explorer.js","utf8");
 const start = js.indexOf("const faunaFactProfiles=");
 const end = js.indexOf("\nfunction factLink",start);
 const p = vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 const l=p.emne_fauna_langhalet_langebarn, t=p.emne_fauna_tverrhalet_langebarn;
 assert.equal(l.redlist.source,"https://lister.artsdatabanken.no/rodlisteforarter/2021/17621");
 assert.equal(l.redlist.code,"LC");
 assert.equal(l.dietSource2,"https://www.cambridge.org/core/journals/journal-of-the-marine-biological-association-of-the-united-kingdom/article/abs/some-notes-on-the-biology-of-the-snake-blenny-lumpenus-lampretaeformis-on-the-west-coast-of-scotland/3B3DC051CC8B63739CCA9C4B213AF79F");
 assert.match(l.diet,/Vest-Skottland.*rundormer/);
 assert.equal(t.lifespanSource,"https://journal.nafo.int/Volumes/Articles/ID/689/Aspects-of-the-Population-Dynamics-and-Biology-of-the-Daubed-Shanny-emLeptoclinus-maculatusem-from-the-Gulf-of-Maine");
 for(const term of ["6 år","Mainebukta","10 år hos hunner","12 år hos hanner","regionale aldersestimater"]) assert.ok(t.lifespan.includes(term),term);
 assert.equal(t.dietSource2,"https://link.springer.com/article/10.1007/s12526-010-0079-3");
 for(const term of ["Calanus","fettsekk","2–3 år","8 cm"]) assert.ok(t.diet.includes(term),term);
 assert.match(js,/Supplerende fødekilde/);
});


test("Phase 95 preserves regional stickleback ages and separate North Sea saithe source", () => {
 const vm = require("node:vm");
 const js = fs.readFileSync("js/ui/nature-explorer.js","utf8");
 const start = js.indexOf("const faunaFactProfiles=");
 const end = js.indexOf("\nfunction factLink",start);
 const p = vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 const n = p.emne_fauna_nipigget_stingsild;
 assert.equal(n.lifespanSource,"https://doi.org/10.1371/journal.pone.0102660");
 for(const term of ["16 fennoskandiske bestander","3 og 7 år","i gjennomsnitt eldre"]) assert.ok(n.lifespan.includes(term),term);
 assert.equal(n.redlist.code,"LC");
 assert.equal(p.emne_fauna_sei.lifespanSource2,"https://www.hi.no/hi/temasider/arter/sei-i-nordsjoen");
 assert.match(p.emne_fauna_sei.lifespan,/20 år i Nordsjøen/);
});
