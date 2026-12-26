// Canonical public city-package leaves for the existing translation audits.
// Translation preparation must never expose a non-admitted city place.
const fs = require('node:fs');
const path = require('node:path');
function publicCityPlaceFiles(root) {
  const registryPath = path.join(root, 'data/cities/manifest.json');
  if (!fs.existsSync(registryPath)) return [];
  const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
  if (!Array.isArray(registry.cities)) throw new Error('Invalid city registry');
  const rows=[], seen=new Set();
  for (const city of registry.cities) {
    const rel=String(city.manifest || '');
    const absolute=path.resolve(root,'data/cities',rel);
    if (!absolute.startsWith(path.resolve(root,'data/cities')+path.sep) || !absolute.endsWith('.json')) throw new Error('Invalid city package path');
    const manifest=JSON.parse(fs.readFileSync(absolute,'utf8'));
    if (city.cityId!==manifest.cityId || !Array.isArray(manifest.places?.files) || !Array.isArray(manifest.runtimeIntegration?.digitalPlaceIds)) throw new Error('Incomplete city package');
    const digital=new Set(manifest.runtimeIntegration.digitalPlaceIds);
    const found=new Set();
    for (const raw of manifest.places.files) {
      const file=path.posix.normalize(String(raw));
      if (!file.startsWith('data/places/') || !file.endsWith('.json')) throw new Error('Invalid city place file: '+file);
      const owner=JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
      if (!digital.has(owner.id)) continue;
      if (!owner.id || owner.hidden===true || owner.stub===true || seen.has(owner.id)) throw new Error('Ambiguous digital city owner '+owner.id);
      seen.add(owner.id);found.add(owner.id);rows.push({id:owner.id,file});
    }
    if (found.size!==digital.size) throw new Error('Digital city roster is incomplete: '+manifest.cityId);
  }
  return rows;
}
module.exports={publicCityPlaceFiles};
