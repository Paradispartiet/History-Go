#!/usr/bin/env node
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const STORIES_MANIFEST = 'data/stories/stories_manifest.json';
const EPISODE_MANIFEST = 'data/stories/stories_episode_v1_manifest.json';
const PLACES_MANIFEST = 'data/places/manifest.json';

type Obj = Record<string, unknown>;
type Story = Obj & {
  id?: unknown;
  place_id?: unknown;
  quality_profile?: unknown;
};

type GovernanceMetrics = {
  totalPlaceRecords: number;
  activeStoryFiles: number;
  totalStories: number;
  legacyStories: number;
  episodeFiles: number;
  episodeStories: number;
  episodeStorySharePercent: number;
  storyCoveredPlaces: number;
  storyPlaceCoveragePercent: number;
  episodeReadyPlaces: number;
  episodeReadyPlaceCoveragePercent: number;
};

function isObj(value: unknown): value is Obj {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function percent(part: number, total: number): number {
  if (total === 0) return 0;
  return Number(((part / total) * 100).toFixed(1));
}

async function readJson(file: string): Promise<unknown> {
  const absolute = path.join(ROOT, file);
  try {
    return JSON.parse(await readFile(absolute, 'utf8'));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Kan ikke lese JSON: ${file} (${message})`);
  }
}

function entityRows(data: unknown, file: string, keys: string[]): unknown[] {
  if (Array.isArray(data)) return data;
  if (isObj(data)) {
    if (text(data.id)) return [data];
    const matches = keys.filter((key) => Array.isArray(data[key]));
    if (matches.length === 1) return data[matches[0]] as unknown[];
  }
  throw new Error(`Sourcefil mangler entydig entity-array: ${file}`);
}

function normalizeDataPath(value: unknown): string {
  const file = text(value);
  if (!file) throw new Error(`Ugyldig tom filsti: ${JSON.stringify(value)}`);
  return file.startsWith('data/') ? file : `data/${file}`;
}

async function activeStoryFiles(): Promise<string[]> {
  const manifests = (await readdir(path.join(ROOT, 'data/stories')))
    .filter((name) => /^stories_manifest.*\.json$/u.test(name))
    .map((name) => `data/stories/${name}`).sort();
  if (!manifests.includes(STORIES_MANIFEST)) throw new Error(`Mangler hovedmanifest: ${STORIES_MANIFEST}`);
  const files = new Set<string>();
  for (const manifest of manifests) {
    const data = await readJson(manifest);
    if (!isObj(data) || !Array.isArray(data.files)) {
      throw new Error(`Stories-manifest må ha files-array: ${manifest}`);
    }
    for (const [index, entry] of data.files.entries()) {
      const raw = typeof entry === 'string' ? entry : isObj(entry) ? entry.path : null;
      if (!text(raw) || (manifest === STORIES_MANIFEST && !isObj(entry))) {
        throw new Error(`Stories-manifest-entry mangler path: manifest=${manifest} index=${index}`);
      }
      files.add(normalizeDataPath(raw));
    }
  }
  return [...files].sort();
}

async function episodeFiles(): Promise<Set<string>> {
  const data = await readJson(EPISODE_MANIFEST);
  if (!isObj(data) || data.version !== 'episode_v1' || !Array.isArray(data.files)) {
    throw new Error(`Episode-manifest må ha version=episode_v1 og files-array: ${EPISODE_MANIFEST}`);
  }
  return new Set(data.files.map(normalizeDataPath));
}

async function totalPlaceRecords(): Promise<number> {
  const data = await readJson(PLACES_MANIFEST);
  if (!isObj(data) || !Array.isArray(data.files)) {
    throw new Error(`Place-manifest må ha files-array: ${PLACES_MANIFEST}`);
  }

  const files = new Set(data.files.map(normalizeDataPath));
  const registry = await readJson('data/cities/manifest.json');
  if (!isObj(registry) || !Array.isArray(registry.cities)) throw new Error('Byregister mangler cities-array');
  const cityIds = new Set<string>();
  for (const entry of registry.cities) {
    const cityId = isObj(entry) ? text(entry.cityId) : '';
    const raw = isObj(entry) ? text(entry.manifest) : '';
    if (!cityId || !raw || cityIds.has(cityId)) throw new Error(`Ugyldig eller duplisert bypakke: ${cityId}`);
    cityIds.add(cityId);
    const relative = raw.replace(/^\.?\//, '');
    const manifest = relative.startsWith('data/') ? relative : `data/cities/${relative}`;
    const city = await readJson(manifest);
    if (!isObj(city) || city.cityId !== cityId || !isObj(city.places) || !Array.isArray(city.places.files)) {
      throw new Error(`Ugyldig bymanifest: ${manifest}`);
    }
    const packageFiles = city.places.files.map(normalizeDataPath);
    if (new Set(packageFiles).size !== packageFiles.length ||
      (typeof city.places.count === 'number' && city.places.count !== packageFiles.length)) {
      throw new Error(`Ugyldig place-filantall i bypakke: ${cityId}`);
    }
    for (const file of packageFiles) files.add(file);
  }

  const seen = new Set<string>();
  for (const file of files) {
    const rows = entityRows(await readJson(file), file, ['places']);
    for (const [index, row] of rows.entries()) {
      if (!isObj(row) || !text(row.id)) {
        throw new Error(`Place-entry mangler id: file=${file} index=${index}`);
      }
      const id = text(row.id);
      if (seen.has(id)) throw new Error(`Duplikat canonical place-id: ${id}`);
      seen.add(id);
    }
  }
  return seen.size;
}

async function collectMetrics(): Promise<GovernanceMetrics> {
  const storyFiles = await activeStoryFiles();
  const strictFiles = await episodeFiles();
  const placeTotal = await totalPlaceRecords();

  const storyIds = new Set<string>();
  const storyPlaces = new Set<string>();
  const episodePlaces = new Set<string>();
  let totalStories = 0;
  let episodeStories = 0;

  for (const file of storyFiles) {
    const rows = entityRows(await readJson(file), file, ['stories']);
    const strictFile = strictFiles.has(file);

    for (const [index, row] of rows.entries()) {
      if (!isObj(row)) throw new Error(`Story må være objekt: file=${file} index=${index}`);
      const story: Story = row;
      const id = text(story.id);
      if (!id) throw new Error(`Story mangler id: file=${file} index=${index}`);
      if (storyIds.has(id)) throw new Error(`Duplikat story-id: ${id}`);
      storyIds.add(id);
      totalStories += 1;

      const placeId = text(story.place_id);
      if (placeId) storyPlaces.add(placeId);

      const isEpisode = strictFile || story.quality_profile === 'episode_v1';
      if (isEpisode) {
        episodeStories += 1;
        if (placeId) episodePlaces.add(placeId);
      }
    }
  }

  for (const file of strictFiles) {
    if (!storyFiles.includes(file)) {
      throw new Error(`Episode-v1-fil er ikke aktivert i stories-manifestet: ${file}`);
    }
  }

  return {
    totalPlaceRecords: placeTotal,
    activeStoryFiles: storyFiles.length,
    totalStories,
    legacyStories: totalStories - episodeStories,
    episodeFiles: strictFiles.size,
    episodeStories,
    episodeStorySharePercent: percent(episodeStories, totalStories),
    storyCoveredPlaces: storyPlaces.size,
    storyPlaceCoveragePercent: percent(storyPlaces.size, placeTotal),
    episodeReadyPlaces: episodePlaces.size,
    episodeReadyPlaceCoveragePercent: percent(episodePlaces.size, placeTotal),
  };
}

function printText(metrics: GovernanceMetrics): void {
  console.log('Stories governance');
  console.log(`- Canonical places: ${metrics.totalPlaceRecords}`);
  console.log(`- Active story files: ${metrics.activeStoryFiles}`);
  console.log(`- Total stories: ${metrics.totalStories}`);
  console.log(`- Episode-v1 files: ${metrics.episodeFiles}`);
  console.log(`- Episode-v1 stories: ${metrics.episodeStories}`);
  console.log(`- Legacy stories: ${metrics.legacyStories}`);
  console.log(`- Episode story share: ${metrics.episodeStorySharePercent.toFixed(1)} %`);
  console.log(`- Story-covered places: ${metrics.storyCoveredPlaces}`);
  console.log(`- Story place coverage: ${metrics.storyPlaceCoveragePercent.toFixed(1)} %`);
  console.log(`- Episode-ready places: ${metrics.episodeReadyPlaces}`);
  console.log(`- Episode-ready place coverage: ${metrics.episodeReadyPlaceCoveragePercent.toFixed(1)} %`);
}

try {
  const metrics = await collectMetrics();
  if (process.argv.includes('--json')) console.log(JSON.stringify(metrics, null, 2));
  else printText(metrics);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Stories governance FAILED: ${message}`);
  process.exitCode = 1;
}
