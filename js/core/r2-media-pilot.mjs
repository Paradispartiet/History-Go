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
