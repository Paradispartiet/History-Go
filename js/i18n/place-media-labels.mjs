// Renderer-only strings. The canonical metadata and image asset are never replaced.
const ASSETS=new Set(['image','frontImage']);
const FIELDS=new Set(['transformation','disclosure','representationScope','credit']);
const GENERIC_CREDIT='History Go · originalillustrasjon, ikke foto';
const PT_GENERIC_CREDIT='History Go · ilustração original, não fotografia';
const own=(v,k)=>v!=null&&Object.prototype.hasOwnProperty.call(v,k);
function ordered(v){
  if(Array.isArray(v))return v.map(ordered);
  if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,ordered(v[k])]));
  return v;
}
const same=(a,b)=>JSON.stringify(ordered(a))===JSON.stringify(ordered(b));
const numerals=s=>(s.match(/[0-9]+(?:[.,][0-9]+)?/g)||[]).sort().join('|');
function matchingFields(place,asset,lang,pack){
  if(lang!=='pt'||!ASSETS.has(asset)||!/^criciuma_[a-z0-9_]+$/.test(String(place?.id||''))||
     pack?.version!==1||pack.language!=='pt'||pack.scope!=='criciuma_place_media_labels'||
     !own(pack.entries,place.id)||!own(pack.entries[place.id],asset))return null;
  const entry=pack.entries[place.id][asset],meta=place[asset+'Meta'];
  if(!entry||!meta||!entry.fields||typeof entry.fields!=='object'||Array.isArray(entry.fields)||
     typeof place[asset]!=='string'||place[asset]!==entry.sourcePath||!same(meta,entry.sourceMeta))return null;
  const expected=[...FIELDS].filter(key=>typeof meta[key]==='string'&&meta[key].trim()&&(key!=='credit'||meta.credit===GENERIC_CREDIT));
  const keys=Object.keys(entry.fields);
  if(!expected.length||keys.length!==expected.length||!keys.every(key=>expected.includes(key)))return null;
  if(!keys.every(key=>{
    const t=entry.fields[key];
    return typeof t==='string'&&t.trim()&&numerals(t)===numerals(meta[key])&&(key!=='credit'||t===PT_GENERIC_CREDIT);
  }))return null;
  return entry.fields;
}
export function mediaLabel(place,asset,field,lang,pack){
  const canonical=ASSETS.has(asset)?place?.[asset+'Meta']?.[field]:undefined;
  if(!FIELDS.has(field))return canonical;
  const fields=matchingFields(place,asset,lang,pack);
  return own(fields,field)?fields[field]:canonical;
}
export function hasMediaLabels(place,lang,pack){
  return [...ASSETS].some(asset=>Boolean(matchingFields(place,asset,lang,pack)));
}

// Keep the stored asset path and full metadata immutable. Only the visible
// original History Go illustration may select its reviewed PT text variant.
export function mediaAsset(place,asset,lang,pack){
  if(!ASSETS.has(asset))return undefined;
  const original=place?.[asset];
  if(!matchingFields(place,asset,lang,pack))return original;
  const name=/^bilder\/illustrasjoner\/places\/([a-z0-9_-]+\.svg)$/i.exec(original||'');
  const meta=place[asset+'Meta'];
  const variant=pack.entries[place.id][asset].illustrationVariant;
  const hash=/^[a-f0-9]{64}$/;
  if(!name||meta?.source!=='history_go_original_editorial_illustration'||meta?.imageKind!=='illustration'||
     !variant||variant.path!=='bilder/illustrasjoner/places/pt-BR/'+name[1]||
     !hash.test(variant.sourceSha256)||!hash.test(variant.variantSha256)||variant.sourceSha256===variant.variantSha256)return original;
  return variant.path;
}
