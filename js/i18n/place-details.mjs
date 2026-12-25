const ORIGINAL = '__hgPlaceDetailsOriginal';
const patterns = new Set([
  'fagverk.intro', 'fagverk.article.#', 'fagverk.concepts.#', 'fagverk.guiding_questions.#',
  'fagverk.lenses.#.title', 'fagverk.lenses.#.prompt', 'fagverk.lenses.#.evidence',
  'fagverk.observable_traces.#.title', 'fagverk.observable_traces.#.observation',
  'fagverk.observable_traces.#.interpretation_boundary',
  'externalLinks.#.label', 'externalLinks.#.previewAlt', 'externalLinks.#.transformation',
  'wonderkammer.learn.#', 'wonderkammer.see.#', 'nature_profile.title', 'nature_profile.summary',
  'nature_profile.themes.#', 'nature_profile.documented_species.rule',
  'destinations.#.title', 'destinations.#.desc', 'destinations.#.imageAlt',
  'destinations.#.imageMeta.disclosure', 'civication_store.#.title', 'civication_store.#.desc',
  'civication_store.#.historicalFunction', 'civication_store.#.placeSpecificReason', 'period',
  'tasks_profile.title', 'tasks_profile.summary', 'tasks_profile.tasks.#.title',
  'tasks_profile.tasks.#.instruction', 'tasks_profile.tasks.#.why',
  'for_na.title', 'for_na.before', 'for_na.now', 'for_na.change', 'for_na.look_for.#',
  'training_profile.title', 'training_profile.summary', 'training_profile.safety',
  'training_profile.exercises.#.title', 'training_profile.exercises.#.instruction',
  'training_profile.exercises.#.why'
]);
const roots = new Set([...patterns].map(p=>p.split('.')[0]));
const prefixes = new Set([...patterns].flatMap(p=>p.split('.').map((_,i)=>p.split('.').slice(0,i+1).join('.'))));
const patternOf = path=>path.map(k=>typeof k==='number'?'#':k).join('.');
function displayFieldCount(value,path){
  const pattern=patternOf(path);
  if(!prefixes.has(pattern))return 0;
  if(typeof value==='string')return patterns.has(pattern)&&value.trim()?1:0;
  if(!value||typeof value!=='object')return 0;
  const entries=Array.isArray(value)?value.map((v,i)=>[i,v]):Object.entries(value);
  return entries.reduce((sum,[key,v])=>sum+displayFieldCount(v,[...path,key]),0);
}

const own = (obj,key)=>obj!=null && Object.prototype.hasOwnProperty.call(obj,key);
const clone = v=>JSON.parse(JSON.stringify(v));
function ordered(v) {
  if(Array.isArray(v))return v.map(ordered);
  if(v && typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,ordered(v[k])]));
  return v;
}
const same = (a,b)=>JSON.stringify(ordered(a))===JSON.stringify(ordered(b));
function validPath(path) {
  return Array.isArray(path) && path.length>0 && path.every(k=>typeof k==='string' ? /^[A-Za-z_][A-Za-z_0-9]*$/.test(k) : Number.isSafeInteger(k)&&k>=0) &&
    patterns.has(patternOf(path));
}
function valueAt(obj,path) {
  for(const k of path){if(!own(obj,k))return undefined;obj=obj[k];}
  return obj;
}
const numericTokens = s=>(s.match(/[0-9]+(?:[.,][0-9]+)?/g)||[]).sort().join('|');
export function localizePlaceDetails(place,lang,pack) {
  if(!place || typeof place!=='object')return place;
  const prior = own(place,ORIGINAL) ? place[ORIGINAL] : null;
  const eligible=lang==='pt'&&/^criciuma_[a-z0-9_]+$/.test(String(place.id||''))&&pack?.version===1&&pack.language==='pt'&&pack.locale==='pt-BR'&&own(pack.entries,place.id);
  if(!prior&&!eligible)return place;
  const out = {...place};
  if(own(place,'__hgI18nOriginal'))Object.defineProperty(out,'__hgI18nOriginal',{value:place.__hgI18nOriginal,enumerable:false,configurable:true,writable:true});
  if(prior)for(const key of roots)if(own(prior,key))out[key]=clone(prior[key]);
  if(!eligible)return out;
  const entry=pack.entries[place.id];
  if(!entry?.roots||!Array.isArray(entry.rows))return out;
  const original={};
  for(const key of roots){
    const rows=entry.rows.filter(r=>Array.isArray(r?.path)&&r.path[0]===key);
    if(!rows.length||!own(entry.roots,key)||!own(out,key)||!same(out[key],entry.roots[key])||rows.length!==displayFieldCount(out[key],[key]))continue;
    const seen=new Set();
    if(!rows.every(r=>{
      if(!validPath(r.path)||typeof r.source!=='string'||typeof r.translation!=='string'||!r.translation.trim()||valueAt(out,r.path)!==r.source||numericTokens(r.source)!==numericTokens(r.translation))return false;
      const sig=JSON.stringify(r.path);if(seen.has(sig))return false;seen.add(sig);return true;
    }))continue;
    original[key]=clone(out[key]);
    if(rows.length===1&&rows[0].path.length===1){out[key]=rows[0].translation;continue;}
    out[key]=clone(out[key]);
    for(const row of rows){const path=row.path.slice(1);const prop=path.pop();valueAt(out[key],path)[prop]=row.translation;}
  }
  if(Object.keys(original).length)Object.defineProperty(out,ORIGINAL,{value:original,enumerable:false,configurable:true});
  return out;
}
