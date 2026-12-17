import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('archive', ROOT / 'scripts/archive-fagverk-source-evidence.py')
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
PLAN = json.loads(mod.acquire.PLAN.read_text())
CANDIDATE = (ROOT / PLAN['candidate']).read_bytes()


class ArchiveTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.store = self.root / 'archive'
        self.store.mkdir(mode=0o700)
        self.docs = {sid: ('<main>' + ''.join('<p>' + a['anchor'] + '</p>' for a in PLAN['anchors'] if a['sourceId'] == sid) + '</main>').encode() for sid in mod.acquire.URLS}

    def write(self, evidence):
        data = json.dumps(evidence).encode()
        p = self.root / 'input.json'
        p.write_bytes(data)
        p.chmod(0o600)
        return p, mod.acquire.sha(data)

    def stage(self, docs):
        evidence = mod.acquire.build_evidence(CANDIDATE, PLAN, docs)
        p, digest = self.write(evidence)
        return evidence, p, digest

    def test_exact_restore_and_replay(self):
        e, p, d = self.stage(self.docs)
        self.assertEqual(mod.archive(self.store, p, d)['status'], 'archived')
        self.assertEqual(mod.archive(self.store, p, d)['status'], 'already-archived')
        self.assertEqual(mod.restore(self.store, d), e)
        self.assertEqual((self.store / (d + '.json')).read_bytes(), p.read_bytes())
        self.assertFalse(mod.compare(self.store, d, d)['requiresEditorialReview'])

    def test_raw_and_text_drift(self):
        _, p, d = self.stage(self.docs)
        mod.archive(self.store, p, d)
        docs = self.docs.copy()
        docs['nist-tn1297-2'] += b'<!-- metadata -->'
        docs['nist-tn1297-4'] += b'<p>Changed text.</p>'
        _, p, d2 = self.stage(docs)
        mod.archive(self.store, p, d2)
        report = mod.compare(self.store, d, d2)
        self.assertTrue(report['requiresEditorialReview'])
        self.assertFalse(report['publicationAllowed'])
        rows = {s['id']: s for s in report['sources']}
        self.assertTrue(rows['nist-tn1297-2']['rawChanged'])
        self.assertFalse(rows['nist-tn1297-2']['normalizedTextChanged'])
        self.assertTrue(rows['nist-tn1297-4']['normalizedTextChanged'])

    def test_reject_tampering_even_with_new_digest(self):
        e, p, d = self.stage(self.docs)
        mod.archive(self.store, p, d)
        for change in ('publicationAllowed', 'candidateSha256', 'offset'):
            bad = copy.deepcopy(e)
            if change == 'offset':
                bad['sources'][0]['anchors'][0]['normalizedTextOffsets'] = [999999]
            else:
                bad[change] = True
            p, wrong = self.write(bad)
            with self.assertRaises(ValueError):
                mod.archive(self.store, p, wrong)
        saved = self.store / (d + '.json')
        saved.write_bytes(b'{}')
        with self.assertRaises(ValueError):
            mod.restore(self.store, d)

    def test_reject_public_paths_symlinks_and_wrong_key(self):
        _, p, d = self.stage(self.docs)
        self.store.chmod(0o755)
        with self.assertRaises(ValueError):
            mod.archive(self.store, p, d)
        self.store.chmod(0o700)
        with self.assertRaises(ValueError):
            mod.archive(self.store, p, '0' * 64)
        with self.assertRaises(ValueError):
            mod.restore(self.store, '../input')
        (self.store / (d + '.json')).symlink_to(p)
        with self.assertRaises(OSError):
            mod.restore(self.store, d)


if __name__ == '__main__':
    unittest.main()
