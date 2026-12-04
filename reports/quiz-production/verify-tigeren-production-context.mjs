// Targeted use of the unchanged canonical audits; never changes playable data.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { auditQuizProductionContext } from '../../scripts/audit-quiz-production-context.mjs';
import { auditQuizProgression } from '../../scripts/audit-quiz-progression.mjs';
import { auditQuizTheoryBinding } from '../../scripts/audit-quiz-theory-binding.mjs';

const originalRoot = process.cwd();
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'tigeren-context-'));
const link = async relative => {
  const destination = path.join(temporary, relative);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.symlink(path.join(originalRoot, relative), destination);
};
try {
  const manifest = JSON.parse(await fs.readFile('data/fag/fag_manifest.json', 'utf8'));
  const by = structuredClone(manifest.by);
  if (!by.quizProduction.targets.tigeren) throw new Error('Tigeren production target is missing');
  by.quizProduction.targets = { tigeren: by.quizProduction.targets.tigeren };
  await fs.mkdir(path.join(temporary, 'data/fag'), { recursive: true });
  await fs.writeFile(path.join(temporary, 'data/fag/fag_manifest.json'), JSON.stringify({ by }));
  for (const relative of ['data/fag/by', 'data/quiz/regler', 'data/quiz/production_briefs',
    'data/quiz/production_context', 'data/places', 'data/stories', 'reports']) await link(relative);
  // The canonical relation resolver deliberately enumerates regular files.
  for (const name of await fs.readdir('data')) {
    if (/^relations.*\.json$/.test(name)) await fs.copyFile(path.join('data', name), path.join(temporary, 'data', name));
  }
  const [context, progression, theory] = await Promise.all([
    auditQuizProductionContext({ root: temporary }),
    auditQuizProgression({ root: temporary }),
    auditQuizTheoryBinding({ root: temporary }),
  ]);
  const report = {
    scope: 'by/tigeren main 6x7 only; supplemental art layer and all other targets excluded explicitly',
    status: [context, progression, theory].every(result => result.status === 'passed') ? 'passed' : 'failed',
    context, progression, theory,
  };
  const outputIndex = process.argv.indexOf('--output');
  if (outputIndex >= 0) await fs.writeFile(process.argv[outputIndex + 1], JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== 'passed') process.exitCode = 1;
} finally {
  await fs.rm(temporary, { recursive: true, force: true });
}
