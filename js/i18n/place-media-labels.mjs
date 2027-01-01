// Renderer-only labels and five reviewed PT diagram variants. Canonical media objects are never replaced.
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

// The five original vectors have Norwegian labels embedded in the image.
// Only their exact reviewed canonical source/pack may select a localized variant.
const PT_DIAGRAMS = new Map([
  ["criciuma_rio_criciuma/image", ["bilder/illustrasjoner/places/criciuma_rio_criciuma_2012_oksygen_hero.svg", "98da5b95afc43e258339471ff0bdf981bed6d69a8ab5373dd06b01a628de8f0b", "bilder/illustrasjoner/places/criciuma_rio_criciuma_2012_oksygen_hero_pt_br.svg"]],
  ["criciuma_parque_ecologico_jose_milanese/image", ["bilder/illustrasjoner/places/criciuma_parque_ecologico_jose_milanese_bromelia_hero.svg", "7951e2371f35ecec739fe7a3a2d997f751e1b107f607af4d30b3c1191580adf7", "bilder/illustrasjoner/places/criciuma_parque_ecologico_jose_milanese_bromelia_hero_pt_br.svg"]],
  ["criciuma_parque_ecologico_jose_milanese/frontImage", ["bilder/illustrasjoner/places/criciuma_parque_ecologico_jose_milanese_bromelia_front.svg", "102ea946eccc0b81faaf4ab878f8ecdd256c041377df50cbf0e0500d101ca96b", "bilder/illustrasjoner/places/criciuma_parque_ecologico_jose_milanese_bromelia_front_pt_br.svg"]],
  ["criciuma_cruz_sao_paulo_apostolo/image", ["bilder/illustrasjoner/places/criciuma_cruz_sao_paulo_apostolo_hero_v667.svg", "316ac262d362b1884a7c028670466ad9539224c40affbc734ac2c970ace165f6", "bilder/illustrasjoner/places/criciuma_cruz_sao_paulo_apostolo_hero_v667_pt_br.svg"]],
  ["criciuma_cruz_sao_paulo_apostolo/frontImage", ["bilder/illustrasjoner/places/criciuma_cruz_sao_paulo_apostolo_front_v673.svg", "9c1ca893239438aa07a1525e40dce0b7d3473f997bac0072e6dbf0b7f537eabf", "bilder/illustrasjoner/places/criciuma_cruz_sao_paulo_apostolo_front_v673_pt_br.svg"]],
]);
export function mediaAsset(place,asset,lang,pack){
  const canonical=place?.[asset];
  if(lang!=='pt'||!ASSETS.has(asset))return canonical;
  const row=PT_DIAGRAMS.get(String(place?.id||'')+'/'+asset);
  const meta=place?.[asset+'Meta'];
  if(!row||canonical!==row[0]||meta?.assetSha256!==row[1]||
     meta.creator!=='History Go'||meta.imageKind!=='illustration'||
     meta.rightsBasis!=='original_editorial_vector_art_no_third_party_photo'||!matchingFields(place,asset,lang,pack))return canonical;
  return row[2];
}
