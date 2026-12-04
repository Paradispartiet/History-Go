import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const BATCH_SIZE = 4;
export const PLACE_TIMEOUT_MS = 20 * 60 * 1000;

// On the Linux Actions runner, GNU timeout signals the command's process
// group, including ordinary descendants of npm/node. Killing only the direct
// child can leave descendants running into the next Place. This is not a
// guarantee for processes that deliberately create a separate session.
export function spawnCloseoutCommand(command, args, options) {
  if (process.platform !== 'linux') return spawnSync(command, args, options);
  const result = spawnSync('timeout', ['--signal=KILL', `${options.timeout / 1000}s`, command, ...args], {
    stdio: options.stdio,
  });
  if (result.signal === 'SIGKILL' || result.status === 137) {
    return { ...result, error: { code: 'ETIMEDOUT' } };
  }
  return result;
}

function validateIds(ids) {
  if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id))) {
    throw new Error('Invalid Place IDs');
  }
  if (new Set(ids).size !== ids.length) throw new Error('Duplicate Place IDs');
}

export function makeBatches(ids) {
  validateIds(ids);
  const batches = [];
  for (let i = 0; i < ids.length; i += BATCH_SIZE) {
    batches.push({ index: batches.length + 1, places: ids.slice(i, i + BATCH_SIZE) });
  }
  return batches;
}

export function runBatch(ids, { spawn = spawnCloseoutCommand, now = Date.now, log = console.log } = {}) {
  validateIds(ids);
  if (ids.length < 1 || ids.length > BATCH_SIZE) throw new Error('Invalid batch size');
  const results = [];
  for (const id of ids) {
    const start = now();
    const commands = [
      ['npm', ['run', 'place:verify', '--', id]],
      [process.execPath, ['scripts/verify-place-closeout-browser.mjs', id]],
    ];
    let failure = null;
    for (const [command, args] of commands) {
      const remaining = PLACE_TIMEOUT_MS - (now() - start);
      if (remaining <= 0) { failure = 'timeout'; break; }
      const result = spawn(command, args, { stdio: 'inherit', timeout: remaining, killSignal: 'SIGKILL' });
      if (result.error || result.status !== 0) {
        failure = result.error?.code || result.signal || `exit ${result.status}`;
        break;
      }
    }
    results.push({ id, ok: failure === null, failure });
    log(`Place closeout ${id}: ${failure === null ? 'PASS' : 'FAIL (' + failure + ')'}`);
  }
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const results = runBatch(JSON.parse(process.env.PLACE_BATCH_JSON || 'null'));
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      '### Place closeout\n\n' + results.map(r => '- ' + r.id + ': ' + (r.ok ? 'PASS' : 'FAIL (' + r.failure + ')')).join('\n') + '\n');
  }
  if (results.some(r => !r.ok)) process.exitCode = 1;
}
