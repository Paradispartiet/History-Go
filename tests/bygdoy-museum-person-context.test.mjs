import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = file => JSON.parse(fs.readFileSync(file,'utf8'));
const canonical = read('data/relations.json');
const pack = read('data/i18n/content/people/pt.json');
const code = fs.readFileSync('js/ui/place-card.js','utf8');
const peopleBlock = code.slice(code.indexOf('  const allPeopleRows = [...popupPersons];'),code.indexOf('  const relationTextHtml = renderRelationCards();'));
assert.ok(peopleBlock.includes('const peopleHtml ='));
const cases = [
  { place:'norsk_folkemuseum', person:'harry_fett', primary:'minneparken_gamlebyen', id:'rel_norsk_folkemuseum_harry_fett_catalogues',
    expected:'Som tidlig amanuensis ved Norsk Folkemuseum utarbeidet Harry Fett katalogene til museets fire første særutstillinger.',
    pt:'Nos primeiros anos como investigador do Norsk Folkemuseum, Harry Fett preparou os catálogos das quatro primeiras exposições temporárias do museu.' },
  { place:'norsk_maritimt_museum', person:'hans_jacob_aall', primary:'norsk_folkemuseum', id:'rel_norsk_maritimt_museum_hans_aall_foundation',
    expected:'Hans Aall satt i styret for det nye sjøfartsmuseet i 1914 og tilbød lokaler på Norsk Folkemuseum.',
    pt:'Em 1914, Hans Aall integrou a direção do recém-criado museu marítimo e disponibilizou instalações no Norsk Folkemuseum.' }
];
function render(placeId,rows,relations,localizeRelation=()=>null){
  return vm.runInNewContext(peopleBlock+'\npeopleHtml',{
    placeId,popupPersons:rows,curatedPlaceRels:relations,
    window:{HG_I18N:{localizePerson:p=>p,personRelationDisplay:localizeRelation}},
    escapePlaceCardHTML:x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  });
}
for(const c of cases){
  test(c.place+' has precisely one cited, correctly scoped People context, with Portuguese source snapshot',()=>{
    const payload=read('data/runtime/place-open/'+c.place+'.json');
    const p=payload.people.find(p=>p.id===c.person);
    assert.ok(p && p.places.includes(c.place) && p.places.includes(c.primary));
    const edges=canonical.filter(r=>r.place===c.place && r.person===c.person && r.ui?.contextualTeaser===true);
    assert.equal(edges.length,1,'must have exactly one reviewed place-specific edge');
    const r=edges[0];
    assert.equal(r.id,c.id);
    assert.equal(r.why,c.expected);
    assert.equal(r.source,'https://norskfolkemuseum.no/en-viktig-aktor-i-det-nasjonale-prosjektet');
    assert.deepEqual(payload.relations.find(row=>row.id===c.id),r);
    assert.deepEqual(pack.relations[c.id].source,r);
    assert.equal(pack.relations[c.id].translation.why,c.pt);
    const html=render(c.place,[p],payload.relations);
    assert.ok(html.includes(c.expected));
    assert.ok(!html.includes(p.desc),'unrelated primary-place text must not leak');
    assert.ok(!html.includes('pc-person-year'));
    assert.ok(html.includes('data-person="'+p.id+'"') && html.includes(p.cardImage||p.image));
    const local=render(c.place,[p],payload.relations,r=>pack.relations[r.id]?.translation||null);
    assert.ok(local.includes(c.pt));
    const primary=render(c.primary,[p],payload.relations);
    assert.ok(primary.includes(p.desc) && primary.includes('pc-person-year'));
    assert.ok(!primary.includes(c.expected));
  });
}
