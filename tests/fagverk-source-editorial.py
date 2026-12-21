import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('editorial', ROOT / 'scripts/review-fagverk-source-deviations.py')
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
acquire = mod.acquire
PLAN = json.loads(acquire.PLAN.read_text())
CANDIDATE = (ROOT / PLAN['candidate']).read_bytes()


class EditorialTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.docs = {sid: ('<main>' + ''.join('<p>' + a['anchor'] + '</p>' for a in PLAN['anchors'] if a['sourceId'] == sid) + '</main>').encode() for sid in acquire.URLS}
        evidence = acquire.build_evidence(CANDIDATE, PLAN, self.docs)
        data = (json.dumps(evidence, ensure_ascii=False, separators=(',', ':')) + '\n').encode()
        p = self.root / 'input.json'
        p.write_bytes(data)
        p.chmod(0o600)
        self.baseline = acquire.sha(data)
        mod.store.archive(self.root, p, self.baseline)

    def check(self, unavailable=None):
        def fetch(url):
            sid = next(s for s, u in acquire.URLS.items() if u == url)
            if sid == unavailable:
                raise TimeoutError()
            return self.docs[sid]
        report = mod.mod.recheck(self.root, self.baseline, fetch, '2026-12-21T00:00:00+00:00')
        return report, mod.mod.journal(self.root, report)

    def test_clean_and_changed_worklist(self):
        _, d = self.check()
        self.assertEqual(mod.worklist(self.root, d)['products'], [])
        self.docs['nist-tn1297-2'] += b'<!-- changed -->'
        _, d = self.check()
        w = mod.worklist(self.root, d)
        self.assertEqual(len(w['products']), 5)
        self.assertTrue(w['completeEvidenceVerified'])
        self.assertFalse(w['publicationAllowed'])
        self.assertIn('mu-a1', mod.html(w))
        self.assertNotIn('mu-q3', mod.html(w))

    def test_individual_decisions_and_replay(self):
        self.docs['nist-tn1297-2'] += b'<p>changed text</p>'
        _, d = self.check()
        a = mod.decision(self.root, d, 'mu-a1', 'needs-revision', 'test', 'Check changed source')
        b = mod.decision(self.root, d, 'mu-a1', 'needs-revision', 'test', 'Check changed source')
        self.assertEqual(a['status'], 'recorded')
        self.assertEqual(b['status'], 'already-recorded')
        self.assertEqual(a['decisionSha256'], b['decisionSha256'])
        self.assertFalse(a['publicationAllowed'])
        with self.assertRaises(ValueError):
            mod.decision(self.root, d, 'mu-q3', 'reject', 'test', 'Not affected')
        with self.assertRaises(ValueError):
            mod.decision(self.root, d, 'mu-a1', 'approve', 'test', 'Not allowed')

    def test_partial_evidence_and_mapping_tampering(self):
        report, d = self.check('nist-tn1297-2')
        self.assertFalse(mod.worklist(self.root, d)['completeEvidenceVerified'])
        with self.assertRaises(ValueError):
            mod.decision(self.root, d, 'mu-a1', 'recommend-for-further-review', 'test', 'Missing source')
        self.assertEqual(mod.decision(self.root, d, 'mu-a1', 'defer', 'test', 'Missing source')['status'], 'recorded')
        report['sources'][0]['products'] = []
        wrong = mod.mod.journal(self.root, report)
        with self.assertRaises(ValueError):
            mod.worklist(self.root, wrong)

    def test_complete_archive_drift_and_tampered_journal(self):
        self.docs['nist-tn1297-2'] += b'<!-- changed -->'
        report, d = self.check()
        report['sources'][0]['status'] = 'text-changed'
        wrong = mod.mod.journal(self.root, report)
        with self.assertRaises(ValueError):
            mod.worklist(self.root, wrong)
        p = self.root / ('recheck-' + d + '.json')
        p.write_bytes(b'{}')
        with self.assertRaises(ValueError):
            mod.worklist(self.root, d)


if __name__ == '__main__':
    unittest.main()
