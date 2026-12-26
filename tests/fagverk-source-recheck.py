import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('recheck', ROOT / 'scripts/recheck-fagverk-source-evidence.py')
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
PLAN = json.loads(mod.acquire.PLAN.read_text())
CANDIDATE = (ROOT / PLAN['candidate']).read_bytes()


class RecheckTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.docs = {sid: ('<main>' + ''.join('<p>' + a['anchor'] + '</p>' for a in PLAN['anchors'] if a['sourceId'] == sid) + '</main>').encode() for sid in mod.acquire.URLS}
        evidence = mod.acquire.build_evidence(CANDIDATE, PLAN, self.docs)
        data = (json.dumps(evidence, ensure_ascii=False, separators=(',', ':')) + '\n').encode()
        path = self.root / 'input.json'
        path.write_bytes(data)
        path.chmod(0o600)
        self.baseline = mod.acquire.sha(data)
        mod.store.archive(self.root, path, self.baseline)

    def run_check(self, unavailable=None):
        def fetch(url):
            sid = next(s for s, u in mod.acquire.URLS.items() if u == url)
            if sid == unavailable:
                raise TimeoutError()
            return self.docs[sid]
        return mod.recheck(self.root, self.baseline, fetch, '2026-12-17T00:00:00+00:00')

    def test_unchanged_and_journal_replay(self):
        report = self.run_check()
        self.assertEqual(report['counts'], {'sources': 5, 'deviations': 0, 'affectedProducts': 0})
        self.assertEqual(report['newEvidenceSha256'], self.baseline)
        digest = mod.journal(self.root, report)
        self.assertEqual(mod.journal(self.root, report), digest)
        self.assertEqual(json.loads((self.root / ('recheck-' + digest + '.json')).read_bytes()), report)
        self.assertFalse(report['baselinePromoted'])

    def test_dependency_graph(self):
        candidate = json.loads(CANDIDATE)
        counts = {sid: len(mod.affected(candidate, sid)[1]) for sid in mod.acquire.URLS}
        self.assertEqual(counts, {'nist-tn1297-2': 5, 'nist-tn1297-4': 7, 'nist-tn1297-6': 5, 'nist-tn1297-d1': 3, 'nist-tn1297-7': 7})

    def test_raw_and_text_changes(self):
        self.docs['nist-tn1297-2'] += b'<!-- metadata -->'
        self.docs['nist-tn1297-6'] += b'<p>New text</p>'
        report = self.run_check()
        rows = {r['id']: r for r in report['sources']}
        self.assertEqual(rows['nist-tn1297-2']['status'], 'raw-changed')
        self.assertEqual(rows['nist-tn1297-6']['status'], 'text-changed')
        self.assertEqual(report['counts']['affectedProducts'], 10)
        self.assertTrue(report['requiresEditorialReview'])
        self.assertFalse(report['publicationAllowed'])
        self.assertNotEqual(report['newEvidenceSha256'], self.baseline)
        mod.store.restore(self.root, report['newEvidenceSha256'])
        mod.store.restore(self.root, self.baseline)

    def test_anchor_loss_and_timeout_keep_baseline(self):
        self.docs['nist-tn1297-2'] = b'<p>Missing anchors</p>'
        report = self.run_check('nist-tn1297-6')
        rows = {r['id']: r for r in report['sources']}
        self.assertEqual(rows['nist-tn1297-2']['status'], 'anchor-deviation')
        self.assertEqual(len(rows['nist-tn1297-2']['missingAnchorLocators']), 2)
        self.assertEqual(rows['nist-tn1297-6']['status'], 'unavailable')
        self.assertEqual(report['counts']['deviations'], 2)
        self.assertEqual(report['counts']['affectedProducts'], 10)
        self.assertIsNone(report['newEvidenceSha256'])
        self.assertTrue(report['requiresEditorialReview'])
        mod.store.restore(self.root, self.baseline)
        self.assertTrue(mod.journal(self.root, report))


if __name__ == '__main__':
    unittest.main()
