const fs = require("fs");
const path = require("path");

type PlaceManifest = { files?: unknown[] };

const REPO_MARKER_PATH = path.join("data", "places", "manifest.json");

type PlaceManifestLoader = {
  manifestPath: string;
  readJson: (relativePath: string) => any;
  loadManifestPlaceFiles: () => string[];
};

function resolveRepoRoot(startDir: string): string {
  let currentDir = path.resolve(startDir);

  while (true) {
    if (fs.existsSync(path.join(currentDir, REPO_MARKER_PATH))) {
      return currentDir;
    }

    const parentDir = path.dirname(currentDir);
    if (parentDir === currentDir) {
      return path.resolve(startDir, "..");
    }

    currentDir = parentDir;
  }
}

function createPlaceManifestLoader(rootDir: string, label: string): PlaceManifestLoader {
  const MANIFEST_PATH = REPO_MARKER_PATH;
  const cityLeaves = new Set<string>();

  function readJson(relativePath: string): any {
    const filePath = path.join(rootDir, relativePath);
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    // Existing i18n audit and stamp consumers accept arrays and place batches.
    return cityLeaves.has(relativePath) ? [parsed] : parsed;
  }

  function loadManifestPlaceFiles(): string[] {
    const manifestFullPath = path.join(rootDir, MANIFEST_PATH);
    if (!fs.existsSync(manifestFullPath)) {
      throw new Error(`[${label}] Missing manifest file: ${MANIFEST_PATH}`);
    }

    const manifest: PlaceManifest | null = readJson(MANIFEST_PATH);
    if (!manifest || !Array.isArray(manifest.files)) {
      throw new Error(`[${label}] Invalid manifest format in ${MANIFEST_PATH}. Expected { files: string[] }.`);
    }

    const legacyFiles = manifest.files.map((manifestPath: unknown, index: number) => {
      const rel = String(manifestPath || "").trim();
      if (!rel) {
        throw new Error(`[${label}] Invalid empty manifest path at index ${index} in ${MANIFEST_PATH}.`);
      }
      if (!rel.endsWith(".json")) {
        throw new Error(`[${label}] Manifest path must point to a JSON file: ${rel}`);
      }

      const normalized = path.posix.normalize(rel);
      if (normalized.startsWith("../") || normalized.includes("/../")) {
        throw new Error(`[${label}] Manifest path escapes data directory: ${rel}`);
      }

      const resolvedRelativePath = path.posix.join("data", normalized);
      const resolvedFullPath = path.join(rootDir, resolvedRelativePath);

      if (!fs.existsSync(resolvedFullPath)) {
        throw new Error(`[${label}] Manifest points to missing file: ${resolvedRelativePath}`);
      }

      return resolvedRelativePath;
    });
    const { publicCityPlaceFiles } = require(path.join(rootDir, "scripts", "city-public-place-manifest.cjs"));
    for (const row of publicCityPlaceFiles(rootDir)) cityLeaves.add(row.file);
    return [...new Set([...legacyFiles, ...cityLeaves])];
  }

  return {
    manifestPath: MANIFEST_PATH,
    readJson,
    loadManifestPlaceFiles
  };
}

module.exports = {
  createPlaceManifestLoader,
  resolveRepoRoot
};
