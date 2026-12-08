// Optional encrypted, user-initiated file backup for Psychology Room.
// Never performs network requests, account sync, logging of private content,
// or storage mutations on import until the user explicitly confirms in the UI.
(function (global) {
  "use strict";

  const FORMAT = "history-go-psychology-encrypted-backup-v1";
  const CONTENT = "history-go-psychology-content-v1";
  const NOTE_KEY = "hg_psychology_workbench_v1";
  const MAP_KEY = "hg_psychology_inner_map_v1";
  const ITERATIONS = 310000;
  const MAX_PLAINTEXT = 8 * 1024 * 1024;
  const MAX_FILE = 12 * 1024 * 1024;
  const RELATIONS = new Set(["connected", "similar", "contrast", "changed", "explore"]);
  const NOTE_FIELDS = ["situation", "thoughts", "feelings", "body", "actions", "next_step"];
  const FOLLOW_FIELDS = ["tried", "outcome", "new_view", "next_step"];

  function failure(code) {
    return Object.assign(new Error(code), { code });
  }

  function webCrypto() {
    const api = global.crypto;
    if (!api || typeof api.getRandomValues !== "function" || !api.subtle) {
      throw failure("crypto_unavailable");
    }
    return api;
  }

  function checkPassword(password) {
    if (typeof password !== "string" || password.length < 12 || password.length > 512) {
      throw failure("invalid_password");
    }
    return password;
  }

  function toBase64(bytes) {
    let binary = "";
    for (let i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    return global.btoa(binary);
  }

  function fromBase64(value, expectedBytes, maxBytes) {
    if (typeof value !== "string" || value.length > Math.ceil(maxBytes * 4 / 3) + 8 ||
        !/^[A-Za-z0-9+/]*={0,2}$/.test(value) || value.length % 4 !== 0) {
      throw failure("invalid_file");
    }
    try {
      const decoded = global.atob(value);
      if (decoded.length > maxBytes ||
          (expectedBytes !== null && decoded.length !== expectedBytes)) {
        throw failure("invalid_file");
      }
      const output = new Uint8Array(decoded.length);
      for (let i = 0; i < decoded.length; i++) output[i] = decoded.charCodeAt(i);
      return output;
    } catch {
      throw failure("invalid_file");
    }
  }

  function readObject(storage, key, fallback) {
    const raw = storage.getItem(key);
    if (raw === null) return fallback;
    if (raw.length > MAX_PLAINTEXT) throw failure("too_large");
    try { return JSON.parse(raw); }
    catch { throw failure("invalid_stored_data"); }
  }

  function normalNote(entry) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry) ||
        typeof entry.id !== "string" || !entry.id ||
        entry.id.length > 129 || typeof entry.situation !== "string" ||
        !entry.situation.trim() || entry.situation.length > 2400) {
      throw failure("invalid_backup");
    }
    const normalized = { id: entry.id };
    if (entry.created_at !== undefined) {
      if (typeof entry.created_at !== "string" || entry.created_at.length > 60) {
        throw failure("invalid_backup");
      }
      normalized.created_at = entry.created_at;
    }
    for (const field of NOTE_FIELDS) {
      const value = entry[field];
      if (value === undefined) continue;
      if (typeof value !== "string" || value.length > 2400) throw failure("invalid_backup");
      normalized[field] = value;
    }
    if (entry.follow_ups !== undefined) {
      if (!Array.isArray(entry.follow_ups) || entry.follow_ups.length > 200) {
        throw failure("invalid_backup");
      }
      normalized.follow_ups = entry.follow_ups.map((follow) => {
        if (!follow || typeof follow !== "object" || Array.isArray(follow) ||
            typeof follow.id !== "string" || follow.id.length > 130 ||
            !follow.id || (follow.created_at !== undefined &&
              (typeof follow.created_at !== "string" || follow.created_at.length > 60))) {
          throw failure("invalid_backup");
        }
        const result = { id: follow.id };
        if (follow.created_at !== undefined) result.created_at = follow.created_at;
        for (const field of FOLLOW_FIELDS) {
          if (follow[field] === undefined) continue;
          if (typeof follow[field] !== "string" || follow[field].length > 2400) {
            throw failure("invalid_backup");
          }
          result[field] = follow[field];
        }
        return result;
      });
    }
    return normalized;
  }

  function validateContent(value) {
    if (!value || value.format !== CONTENT || !Array.isArray(value.workbench) ||
        value.workbench.length > 1500 || !value.inner_map ||
        typeof value.inner_map !== "object" || Array.isArray(value.inner_map)) {
      throw failure("invalid_backup");
    }
    const notes = value.workbench.map(normalNote);
    const noteIds = new Set(notes.map((note) => note.id));
    if (noteIds.size !== notes.length) throw failure("invalid_backup");
    const map = value.inner_map;
    const ids = map.selected_ids === undefined ? [] : map.selected_ids;
    if (!Array.isArray(ids) || ids.length > 16 ||
        ids.some((id) => typeof id !== "string" || !noteIds.has(id)) ||
        new Set(ids).size !== ids.length) throw failure("invalid_backup");
    const selected = new Set(ids);

    const rawLinks = map.links === undefined ? [] : map.links;
    if (!Array.isArray(rawLinks) || rawLinks.length > 32) throw failure("invalid_backup");
    const links = [];
    const pairs = new Set();
    for (const link of rawLinks) {
      if (!link || typeof link.from !== "string" || typeof link.to !== "string" ||
          !selected.has(link.from) || !selected.has(link.to) ||
          link.from === link.to || !RELATIONS.has(link.kind)) throw failure("invalid_backup");
      const key = [link.from, link.to].sort().join("\u0000");
      if (pairs.has(key)) throw failure("invalid_backup");
      pairs.add(key);
      links.push({ from: link.from, to: link.to, kind: link.kind });
    }

    const rawLayout = map.layout === undefined ? {} : map.layout;
    if (!rawLayout || typeof rawLayout !== "object" || Array.isArray(rawLayout)) {
      throw failure("invalid_backup");
    }
    const layout = Object.create(null);
    for (const id of Object.keys(rawLayout)) {
      const point = rawLayout[id];
      if (!selected.has(id) || !point || typeof point.x !== "number" ||
          typeof point.y !== "number" || !Number.isFinite(point.x) ||
          !Number.isFinite(point.y) || point.x < 0.11 || point.x > 0.89 ||
          point.y < 0.1 || point.y > 0.9) throw failure("invalid_backup");
      layout[id] = { x: point.x, y: point.y };
    }

    const rawGroups = map.groups === undefined ? [] : map.groups;
    if (!Array.isArray(rawGroups) || rawGroups.length > 6) throw failure("invalid_backup");
    const groups = [];
    const groupIds = new Set();
    for (const item of rawGroups) {
      if (!item || typeof item.id !== "string" || !/^group-[1-6]$/.test(item.id) ||
          typeof item.label !== "string" || !item.label.trim() ||
          item.label.trim().length > 40 || groupIds.has(item.id)) throw failure("invalid_backup");
      groups.push({ id: item.id, label: item.label.trim() });
      groupIds.add(item.id);
    }
    const rawAssignments = map.assignments === undefined ? {} : map.assignments;
    if (!rawAssignments || typeof rawAssignments !== "object" ||
        Array.isArray(rawAssignments)) throw failure("invalid_backup");
    const assignments = Object.create(null);
    for (const id of Object.keys(rawAssignments)) {
      if (!selected.has(id) || !groupIds.has(rawAssignments[id])) throw failure("invalid_backup");
      assignments[id] = rawAssignments[id];
    }
    return {
      format: CONTENT, workbench: notes,
      inner_map: { version: 4, selected_ids: ids, links, layout, groups, assignments }
    };
  }

  async function deriveKey(password, salt, usage) {
    const api = webCrypto();
    const text = new global.TextEncoder().encode(checkPassword(password));
    const sourceKey = await api.subtle.importKey("raw", text,
      { name: "PBKDF2" }, false, ["deriveKey"]);
    return api.subtle.deriveKey({
      name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS
    }, sourceKey, { name: "AES-GCM", length: 256 }, false, [usage]);
  }

  async function exportEncrypted(storage, password) {
    if (!storage || typeof storage.getItem !== "function") throw failure("storage_failed");
    const raw = {
      format: CONTENT,
      workbench: readObject(storage, NOTE_KEY, []),
      inner_map: readObject(storage, MAP_KEY, { selected_ids: [] })
    };
    const data = validateContent(raw);
    const plaintext = new global.TextEncoder().encode(JSON.stringify(data));
    if (plaintext.length > MAX_PLAINTEXT) throw failure("too_large");
    const api = webCrypto();
    const salt = api.getRandomValues(new Uint8Array(16));
    const iv = api.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt, "encrypt");
    const encrypted = await api.subtle.encrypt({
      name: "AES-GCM", iv, additionalData: new global.TextEncoder().encode(FORMAT)
    }, key, plaintext);
    const envelope = {
      format: FORMAT, version: 1,
      kdf: "PBKDF2-SHA256", iterations: ITERATIONS,
      cipher: "AES-256-GCM",
      salt: toBase64(salt), iv: toBase64(iv),
      data: toBase64(new Uint8Array(encrypted))
    };
    return { text: JSON.stringify(envelope), count: data.workbench.length };
  }

  async function decryptBackup(fileText, password) {
    checkPassword(password);
    if (typeof fileText !== "string" || fileText.length > MAX_FILE) {
      throw failure("invalid_file");
    }
    let envelope;
    try { envelope = JSON.parse(fileText); }
    catch { throw failure("invalid_file"); }
    if (!envelope || envelope.format !== FORMAT || envelope.version !== 1 ||
        envelope.kdf !== "PBKDF2-SHA256" || envelope.iterations !== ITERATIONS ||
        envelope.cipher !== "AES-256-GCM") throw failure("invalid_file");
    const salt = fromBase64(envelope.salt, 16, 16);
    const iv = fromBase64(envelope.iv, 12, 12);
    const data = fromBase64(envelope.data, null, MAX_PLAINTEXT + 16);
    const key = await deriveKey(password, salt, "decrypt");
    let plaintext;
    try {
      plaintext = await webCrypto().subtle.decrypt({
        name: "AES-GCM", iv, additionalData: new global.TextEncoder().encode(FORMAT)
      }, key, data);
    } catch {
      throw failure("cannot_decrypt");
    }
    if (plaintext.byteLength > MAX_PLAINTEXT) throw failure("invalid_file");
    let parsed;
    try { parsed = JSON.parse(new global.TextDecoder("utf-8", { fatal: true }).decode(plaintext)); }
    catch { throw failure("invalid_file"); }
    return validateContent(parsed);
  }

  async function restoreEncrypted(storage, fileText, password) {
    if (!storage || typeof storage.getItem !== "function" ||
        typeof storage.setItem !== "function" || typeof storage.removeItem !== "function") {
      throw failure("storage_failed");
    }
    // A first version deliberately never overwrites or merges existing local notes.
    if (storage.getItem(NOTE_KEY) !== null || storage.getItem(MAP_KEY) !== null) {
      throw failure("archive_not_empty");
    }
    const data = await decryptBackup(fileText, password);
    // Decryption is asynchronous. The user may have created a note or a map
    // while it was running, possibly in another tab. Check again immediately
    // before writing so an archive that became non-empty is not overwritten.
    if (storage.getItem(NOTE_KEY) !== null || storage.getItem(MAP_KEY) !== null) {
      throw failure("archive_not_empty");
    }
    // Only write after authentication, integrity verification and schema validation.
    // localStorage does not provide a cross-tab transaction; this check
    // narrows the race window but does not promise atomic multi-tab writes.
    let wrote = false;
    try {
      storage.setItem(NOTE_KEY, JSON.stringify(data.workbench));
      wrote = true;
      storage.setItem(MAP_KEY, JSON.stringify(data.inner_map));
    } catch {
      if (wrote) {
        try { storage.removeItem(NOTE_KEY); }
        catch { throw failure("rollback_failed"); }
      }
      throw failure("storage_failed");
    }
    return { count: data.workbench.length, selected: data.inner_map.selected_ids.length };
  }


  // Separate format: the existing v1 note/map backup and AHA vault remain unchanged.
  const FULL_FORMAT = "psykorom-full-encrypted-archive-v1";
  const FULL_KEYS = Object.freeze([
    "hg_psychology_profile_v1", "hg_psychology_sessions_v1",
    "hg_psychology_insights_v1", "hg_psychology_path_progress_v1",
    "hg_psychology_path_reflections_v1", NOTE_KEY, MAP_KEY
  ]);
  const record = x => x !== null && typeof x === "object" && !Array.isArray(x);
  function requireValid(ok) { if (!ok) throw failure("invalid_backup"); }
  function validateJson(value, depth = 0) {
    requireValid(depth <= 24);
    if (value === null || typeof value === "boolean" || typeof value === "string") return;
    if (typeof value === "number") { requireValid(Number.isFinite(value)); return; }
    if (Array.isArray(value)) { value.forEach(v => validateJson(v, depth + 1)); return; }
    requireValid(record(value));
    for (const [key, item] of Object.entries(value)) {
      requireValid(!["__proto__", "prototype", "constructor"].includes(key));
      validateJson(item, depth + 1);
    }
  }
  const optionalString = x => x === undefined || x === null || typeof x === "string";
  const nonnegative = x => typeof x === "number" && Number.isFinite(x) && x >= 0;
  const scoreRecord = x => record(x) && Object.values(x).every(nonnegative);
  function validateFull(value) {
    requireValid(record(value) && value.format === FULL_FORMAT && record(value.stores));
    const stores = value.stores;
    requireValid(Object.keys(stores).length === FULL_KEYS.length &&
      FULL_KEYS.every(key => Object.prototype.hasOwnProperty.call(stores, key)));
    validateJson(stores);
    const [profile, sessions, insights, progress, reflections, notes, map] = FULL_KEYS.map(k => stores[k]);
    if (profile !== null) {
      requireValid(record(profile));
      for (const key of ["insight_points","completed_sessions","psychology_competence"]) {
        requireValid(profile[key] === undefined || nonnegative(profile[key]));
      }
      requireValid(optionalString(profile.last_session_at));
      requireValid(profile.screening === undefined || scoreRecord(profile.screening));
    }
    for (const list of [sessions, insights]) {
      if (list === null) continue;
      requireValid(Array.isArray(list));
      for (const entry of list) {
        requireValid(record(entry) && typeof entry.id === "string" &&
          typeof entry.type === "string" && typeof entry.title === "string");
        for (const key of ["source_id","reflection","created_at","path_id","top_dimension","result_title","result_text","recommended_exercise_id"]) {
          requireValid(optionalString(entry[key]));
        }
        for (const key of ["insight_points","day","top_score"]) {
          requireValid(entry[key] === undefined || nonnegative(entry[key]));
        }
        for (const key of ["answers","dimensions"]) {
          requireValid(entry[key] === undefined || scoreRecord(entry[key]));
        }
      }
    }
    if (progress !== null) {
      requireValid(record(progress));
      for (const [id, item] of Object.entries(progress)) {
        requireValid(record(item) && item.path_id === id &&
          Number.isInteger(item.current_day) && item.current_day >= 1 && item.current_day <= 7 &&
          Array.isArray(item.completed_days) && item.completed_days.every(d => Number.isInteger(d) && d >= 1 && d <= 7));
        for (const key of ["started_at","completed_at","reward_claimed_at","workbench_entry_id"]) requireValid(optionalString(item[key]));
      }
    }
    if (reflections !== null) {
      requireValid(record(reflections));
      for (const days of Object.values(reflections)) {
        requireValid(record(days));
        for (const [day, item] of Object.entries(days)) {
          requireValid(/^[1-7]$/.test(day) && record(item) &&
            typeof item.reflection === "string" && optionalString(item.updated_at));
        }
      }
    }
    // Reuse the original strict note/map validation without dropping raw fields.
    validateContent({format: CONTENT, workbench: notes === null ? [] : notes,
      inner_map: map === null ? {selected_ids: []} : map});
    return stores;
  }
  async function exportFullEncrypted(storage, password) {
    if (!storage || typeof storage.getItem !== "function") throw failure("storage_failed");
    // Distinguish a missing key from corrupt stored JSON null.
    const stores = Object.fromEntries(FULL_KEYS.map(k => {
      const raw = storage.getItem(k);
      if (raw === null) return [k, null];
      if (raw.length > MAX_PLAINTEXT) throw failure("too_large");
      let value;
      try { value = JSON.parse(raw); }
      catch { throw failure("invalid_stored_data"); }
      if (value === null) throw failure("invalid_stored_data");
      return [k, value];
    }));
    const payload = {format: FULL_FORMAT, stores};
    validateFull(payload);
    const plaintext = new global.TextEncoder().encode(JSON.stringify(payload));
    if (plaintext.length > MAX_PLAINTEXT) throw failure("too_large");
    const api = webCrypto(), salt = api.getRandomValues(new Uint8Array(16)), iv = api.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt, "encrypt");
    const encrypted = await api.subtle.encrypt({name:"AES-GCM", iv,
      additionalData:new global.TextEncoder().encode(FULL_FORMAT)},key,plaintext);
    return {text:JSON.stringify({format:FULL_FORMAT, version:1,kdf:"PBKDF2-SHA256",iterations:ITERATIONS,
      cipher:"AES-256-GCM",salt:toBase64(salt),iv:toBase64(iv),data:toBase64(new Uint8Array(encrypted))}),
      count:FULL_KEYS.filter(k=>stores[k]!==null).length};
  }
  async function decryptFullArchive(fileText,password) {
    checkPassword(password);
    if (typeof fileText !== "string" || fileText.length > MAX_FILE) throw failure("invalid_file");
    let envelope;
    try { envelope=JSON.parse(fileText); } catch { throw failure("invalid_file"); }
    if (!envelope || envelope.format!==FULL_FORMAT || envelope.version!==1 ||
      envelope.kdf!=="PBKDF2-SHA256" || envelope.iterations!==ITERATIONS || envelope.cipher!=="AES-256-GCM") throw failure("invalid_file");
    const salt=fromBase64(envelope.salt,16,16),iv=fromBase64(envelope.iv,12,12),
      data=fromBase64(envelope.data,null,MAX_PLAINTEXT+16);
    const key=await deriveKey(password,salt,"decrypt");
    let plaintext;
    try { plaintext=await webCrypto().subtle.decrypt({name:"AES-GCM",iv,
      additionalData:new global.TextEncoder().encode(FULL_FORMAT)},key,data); }
    catch { throw failure("cannot_decrypt"); }
    if (plaintext.byteLength>MAX_PLAINTEXT) throw failure("invalid_file");
    let parsed;
    try { parsed=JSON.parse(new global.TextDecoder("utf-8",{fatal:true}).decode(plaintext)); }
    catch { throw failure("invalid_file"); }
    return validateFull(parsed);
  }
  async function restoreFullEncrypted(storage,fileText,password) {
    if (!storage || !["getItem","setItem","removeItem"].every(k=>typeof storage[k]==="function")) throw failure("storage_failed");
    const ensureEmpty=()=>{ if(FULL_KEYS.some(k=>storage.getItem(k)!==null)) throw failure("archive_not_empty"); };
    ensureEmpty();
    const stores=await decryptFullArchive(fileText,password);
    ensureEmpty();
    const written=[];
    try {
      for (const k of FULL_KEYS) {
        if(stores[k]===null) continue;
        if(storage.getItem(k)!==null) throw failure("archive_not_empty");
        const raw=JSON.stringify(stores[k]);
        storage.setItem(k,raw);
        written.push([k,raw]);
      }
    } catch(error) {
      // Best effort rollback only of values written by this import.
      // localStorage is not a transactional database across tabs.
      let rollbackFailed=false;
      for (const [k,raw] of written.reverse()) {
        try { if(storage.getItem(k)===raw) storage.removeItem(k); else rollbackFailed=true; }
        catch { rollbackFailed=true; }
      }
      if(rollbackFailed) throw failure("rollback_failed");
      throw failure(error?.code==="archive_not_empty"?"archive_not_empty":"storage_failed");
    }
    return {count:written.length};
  }

  global.HGPsychologyPrivateBackup = Object.freeze({
    exportEncrypted, decryptBackup, restoreEncrypted,
    format: FORMAT, maxFileBytes: MAX_FILE,
    fullFormat: FULL_FORMAT, fullKeys: FULL_KEYS,
    exportFullEncrypted, decryptFullArchive, restoreFullEncrypted
  });
})(window);
