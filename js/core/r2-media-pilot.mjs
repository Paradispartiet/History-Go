// Opt-in pilot only. Existing relative image paths remain the default.
const TEST_ORIGIN = "https://pub-abe2a64010c3432ca0c0f4bb0e8fa547.r2.dev";
const PILOT_PATH = /^bilder\/merker\/(?:musikk-brodert-v1\.webp|musikk\/undermerker\/[a-z_]+-brodert-v2\.webp)$/;
const HASH = /^[a-f0-9]{64}$/;

export function resolvePilotImage(path, manifest, { enabled = false } = {}) {
  const local = { primary: path, fallback: null };
  if (!enabled || typeof path !== "string" || !PILOT_PATH.test(path)) return local;
  if (manifest?.version !== 1 || manifest.scope !== "music-pilot" ||
      manifest.production_enabled !== false || manifest.test_origin !== TEST_ORIGIN ||
      !manifest.images || !Object.hasOwn(manifest.images, path)) return local;
  const row = manifest.images[path];
  if (!row || !HASH.test(row.sha256) || row.content_type !== "image/webp" ||
      !Number.isSafeInteger(row.bytes) || row.bytes <= 0 ||
      row.key !== `media/v1/${row.sha256}/${path.split("/").pop()}`) return local;
  return { primary: TEST_ORIGIN + "/" + row.key, fallback: path };
}

// Staged PNG parent pilot: deliberately separate from the existing music resolver.
// No production caller or manifest is added here. A future isolated pilot must
// supply an actual verified-mirror manifest after the release gates pass.
const PNG_PARENT_PATHS = new Set([
  "bilder/merker/historie.PNG",
  "bilder/merker/sport.PNG",
  "bilder/merker/politikk.PNG",
  "bilder/merker/Subkultur3.PNG"
]);

export function resolvePngPilotImage(path, manifest, { enabled = false } = {}) {
  const local = { primary: path, fallback: null };
  if (!enabled || !PNG_PARENT_PATHS.has(path)) return local;
  if (manifest?.version !== 1 || manifest.scope !== "png-parent-pilot" ||
      manifest.production_enabled !== false || manifest.test_origin !== TEST_ORIGIN ||
      !manifest.images || !Object.hasOwn(manifest.images, path)) return local;
  const row = manifest.images[path];
  if (!row || typeof row.sha256 !== "string" || !HASH.test(row.sha256) ||
      row.content_type !== "image/png" ||
      !Number.isSafeInteger(row.bytes) || row.bytes <= 0 ||
      row.key !== `media/v1/${row.sha256}/${path.split("/").pop()}` ||
      row.verified_url !== TEST_ORIGIN + "/" + row.key) return local;
  return { primary: row.verified_url, fallback: path };
}

// Reused UI elements need one owner per image request. In particular, the badge
// modal reuses its image element when the selected badge changes.
// The caller still has to opt in and provide an approved manifest; no global
// app flag or production origin is introduced here.
export function createPilotImageBinding(img) {
  let cancel = () => {};
  return {
    set(path, manifest, options = {}) {
      cancel();
      const plan = resolvePilotImage(path, manifest, options);
      cancel = loadPilotImage(img, plan, options);
      return plan;
    },
    dispose() {
      cancel();
      cancel = () => {};
    }
  };
}

// Use with a dedicated, newly created image element in the isolated pilot view.
// No credentials, fetch/CORS dependency or changes to global app image handling.
export function loadPilotImage(img, plan, { timeoutMs = 8000 } = {}) {
  let timer;
  let active = true;
  function cleanup() {
    clearTimeout(timer);
    img.removeEventListener("load", onLoad);
    img.removeEventListener("error", fallback);
    active = false;
  }
  function onLoad() { cleanup(); }
  function fallback() {
    if (!active) return;
    cleanup();
    if (plan.fallback) img.src = plan.fallback;
  }
  if (plan.fallback) {
    img.addEventListener("load", onLoad);
    img.addEventListener("error", fallback);
    timer = setTimeout(fallback, timeoutMs);
  }
  img.src = plan.primary;
  return cleanup;
}
