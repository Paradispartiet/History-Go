import test from 'node:test';
import assert from 'node:assert/strict';
import {historyGoNotebookContext,historyGoNotebookFragment} from '../js/integrations/aha-notebook-context.mjs';

test('History Go creates the versioned public-only fragment from canonical context records',()=>{
 const place={id:'criciuma_casa_da_cultura',name:'Casa da Cultura',desc:'Public description'};
 const person={id:'example_person',name:'Public name',notes:'private text to omit'};
 assert.deepEqual(historyGoNotebookContext('place',place),{kind:'place',id:place.id});
 assert.equal(historyGoNotebookFragment('place',place),'#hgNote=1&kind=place&id=criciuma_casa_da_cultura');
 assert.equal(historyGoNotebookFragment('person',person,place),'#hgNote=1&kind=person&id=example_person&place=criciuma_casa_da_cultura');
 assert.equal(historyGoNotebookFragment('fagverk',place),'#hgNote=1&kind=fagverk&id=criciuma_casa_da_cultura');
 assert.equal(historyGoNotebookFragment('knowledge',{id:'ku_123'},place),'#hgNote=1&kind=knowledge&id=ku_123&place=criciuma_casa_da_cultura');
 assert.equal(historyGoNotebookFragment('place',{id:'ullevål_hageby'}),'#hgNote=1&kind=place&id=ullev%C3%A5l_hageby');
});
test('sender does not read, spread or include private note text or account details',()=>{
 const poison={id:'example_person',get name(){throw Error('name must not be read')},get noteText(){throw Error('private')},get ownerId(){throw Error('owner')},get access_token(){throw Error('token')}};
 const fragment=historyGoNotebookFragment('person',poison,{id:'place_a',get lat(){throw Error('coordinates')}});
 assert.equal(fragment,'#hgNote=1&kind=person&id=example_person&place=place_a');
 assert.deepEqual([...new URLSearchParams(fragment.slice(1)).keys()],['hgNote','kind','id','place']);
});
test('invalid identifiers, wrong kinds, wrong associations and ambiguous data fail closed',()=>{
 for(const [kind,entity,place] of [['note',{id:'x'}],['place',{id:'a/b'}],['place',{id:'a&text=private'}],['place',{id:'x'.repeat(121)}],['place',{id:'ø\u0301'}],['place',{id:'x'}, {id:'y'}],['person',null],['knowledge',{id:'x'},{id:'<bad>'}],['fagverk',{id:'x'},{id:'y'}],['place',{id:22}],['person',{id:'x'},'y']]){
  assert.throws(()=>historyGoNotebookFragment(kind,entity,place),/invalid_historygo_context/);
 }
});
