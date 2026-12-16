import { isDeepStrictEqual } from 'node:util';

function stripPlaceScopeFromPlace(place) {
  if (!place || typeof place !== 'object' || Array.isArray(place) || typeof place.id !== 'string') return place;
  const copy = { ...place };
  delete copy.placeScope;
  return copy;
}

function stripImageNeutralFieldsFromPlace(place) {
  const copy = stripPlaceScopeFromPlace(place);
  if (!copy || typeof copy !== 'object' || Array.isArray(copy) || typeof copy.id !== 'string') return copy;
  if (!copy.quiz_profile || typeof copy.quiz_profile !== 'object' || Array.isArray(copy.quiz_profile)) return copy;
  const quizProfile = { ...copy.quiz_profile };
  delete quizProfile.contrast_targets;
  return { ...copy, quiz_profile: quizProfile };
}

function withoutTopLevelPlaceScope(data) {
  if (Array.isArray(data)) return data.map(stripPlaceScopeFromPlace);
  if (data && typeof data === 'object' && Array.isArray(data.places)) {
    return { ...data, places: data.places.map(stripPlaceScopeFromPlace) };
  }
  return stripPlaceScopeFromPlace(data);
}

export function isPlaceScopeOnlyJsonChange(before, after) {
  if (isDeepStrictEqual(before, after)) return false;
  return isDeepStrictEqual(withoutTopLevelPlaceScope(before), withoutTopLevelPlaceScope(after));
}

function withoutImageNeutralFields(data) {
  if (Array.isArray(data)) return data.map(stripImageNeutralFieldsFromPlace);
  if (data && typeof data === 'object' && Array.isArray(data.places)) {
    return { ...data, places: data.places.map(stripImageNeutralFieldsFromPlace) };
  }
  return stripImageNeutralFieldsFromPlace(data);
}

export function isPlaceImageNeutralJsonChange(before, after) {
  if (isDeepStrictEqual(before, after)) return false;
  return isDeepStrictEqual(withoutImageNeutralFields(before), withoutImageNeutralFields(after));
}

export function isImageOptionalMicroPlace(place) {
  return place?.placeTier === 'micro'
    && place?.micro_place_profile?.schema === 'history_go_micro_place_profile_v1';
}

// Geographic maintenance keeps existing image requirements visible in the
// full audit. This classification applies only to existing place records.
const geographicKeys = new Set([
  'lat', 'lon', 'locatorType', 'sourceProvider', 'sourceObjectId',
  'geocodeAccuracy', 'coordRole', 'coordType', 'coordStatus', 'coordSource', 'coordNote'
]);
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const lookupText = v => typeof v === 'string' && v.trim().length > 0;
const validPosition = p => Number.isFinite(p.lat) && Math.abs(p.lat) <= 90
  && Number.isFinite(p.lon) && Math.abs(p.lon) <= 180 && (p.lat !== 0 || p.lon !== 0);
const addressKeys = ['city', 'country', 'number', 'postcode', 'street'];

function isNewOfficialAddress(before, after) {
  const address = after.address;
  return !Object.hasOwn(before, 'address')
    && after.sourceProvider === 'official_address'
    && ['address_point', 'address_point_inside_building', 'entrance_address_reference'].includes(after.coordType)
    && object(address)
    && isDeepStrictEqual(Object.keys(address).sort(), addressKeys)
    && addressKeys.every(k => lookupText(address[k]))
    && /^[A-Z]{2}$/.test(address.country);
}

function pairIsGeographyOnly(before, after, allowNewAddress) {
  if (isDeepStrictEqual(before, after)) return object(before) && lookupText(before.id);
  if (!object(before) || !object(after) || !lookupText(before.id) || before.id !== after.id
    || !validPosition(before) || !validPosition(after)
    || (before.lat === after.lat && before.lon === after.lon)
    || !lookupText(after.coordSource) || !lookupText(after.sourceProvider)
    || !lookupText(after.sourceObjectId)) return false;
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].every(key => {
    if (Object.hasOwn(before, key) === Object.hasOwn(after, key)
        && isDeepStrictEqual(before[key], after[key])) return true;
    if (key === 'address') return allowNewAddress && isNewOfficialAddress(before, after);
    return geographicKeys.has(key) && (key === 'lat' || key === 'lon' || lookupText(after[key]));
  });
}

export function isPlaceGeographyOnlyJsonChange(before, after, { allowNewAddress = false } = {}) {
  if (isDeepStrictEqual(before, after)) return false;
  const rows = (oldRows, newRows) => oldRows.length === newRows.length
    && oldRows.every((p, i) => pairIsGeographyOnly(p, newRows[i], allowNewAddress));
  if (Array.isArray(before) && Array.isArray(after)) return rows(before, after);
  if (object(before) && object(after) && Array.isArray(before.places) && Array.isArray(after.places)) {
    const { places: oldRows, ...oldRest } = before;
    const { places: newRows, ...newRest } = after;
    return isDeepStrictEqual(oldRest, newRest) && rows(oldRows, newRows);
  }
  return pairIsGeographyOnly(before, after, allowNewAddress);
}
