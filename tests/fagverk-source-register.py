import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('register', ROOT / 'scripts/register-fagverk-source-editorial.py')
reg = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reg)
recheck = reg.editorial.mod
acquire = reg.acquire
PLAN = json.loads(acquire.PLAN.read_text())
CANDIDATE = (ROOT / PLAN['candidate']).read_bytes()


class RegisterTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.docs = {sid: ('<main>' + ''.join('<p>' + a['anchor'] + '</p>' for a in PLAN['anchors'] if a['sourceId'] == sid) + '</main>').encode() for sid in acquire.URLS}
        evidence = acquire.build_evidence(CANDIDATE, PLAN, self.docs)
        data = (json.dumps(evidence, ensure_ascii=False, separators=(',', ':')) + '\n').encode()
        path = self.root / 'input.json'
        path.write_bytes(data)
        path.chmod(0o600)
        self.baseline = acquire.sha(data)
        reg.store.archive(self.root, path, self.baseline)
        _, db = reg.open_register(self.root, create=True)
        db.close()

    def journal(self, unavailable=False):
        docs = dict(self.docs)
        docs['nist-tn1297-2'] += b'<!-- drift -->'
        def fetch(url):
            sid = next(s for s,u in acquire.URLS.items() if u == url)
            if unavailable and sid == 'nist-tn1297-2':
                raise TimeoutError()
            return docs[sid]
        report = recheck.recheck(self.root, self.baseline, fetch, '2026-12-21T00:00:00+00:00')
        return recheck.journal(self.root, report)

    def add(self, journal, head=reg.ZERO):
        return reg.mutate(self.root, {'type':'journal','journal':journal}, head)

    def payload(self, journal, previous=reg.ZERO, action='needs-revision', product='mu-a1'):
        return {'type':'decision','journal':journal,'product':product,'action':action,'reviewer':'test','reason':'Check source version','expectedPrevious':previous}

    def test_register_replay_and_history(self):
        journal = self.journal()
        a = self.add(journal)
        self.assertEqual(self.add(journal, a['head'])['status'], 'already-recorded')
        p = self.payload(journal)
        b = reg.mutate(self.root, p, a['head'])
        self.assertEqual(reg.mutate(self.root,p,b['head'])['eventDigest'], b['eventDigest'])
        c = reg.mutate(self.root,self.payload(journal,b['eventDigest'],'defer'),b['head'])
        summary = reg.summary(self.root,c['head'])
        self.assertEqual(summary['counts'],{'journals':1,'events':3,'products':5,'pending':4,'decisions':2})
        self.assertEqual(summary['journals'][0]['products'][0]['reviewStatus'],'defer')
        self.assertFalse(summary['publicationAllowed'])

    def test_stale_and_unregistered_rejected(self):
        journal = self.journal()
        with self.assertRaises(ValueError):
            reg.mutate(self.root,self.payload(journal),reg.ZERO)
        a = self.add(journal)
        with self.assertRaises(ValueError):
            self.add(journal)
        b = reg.mutate(self.root,self.payload(journal),a['head'])
        for p in (self.payload(journal,action='defer'), self.payload(journal,product='mu-q3'), self.payload(journal,action='approve')):
            with self.assertRaises(ValueError):
                reg.mutate(self.root,p,b['head'])
        self.assertEqual(reg.summary(self.root,b['head'])['counts']['events'],2)

    def test_incomplete_and_multiple_journals(self):
        a = self.add(self.journal())
        j = self.journal(True)
        b = self.add(j,a['head'])
        with self.assertRaises(ValueError):
            reg.mutate(self.root,self.payload(j,action='recommend-for-further-review'),b['head'])
        c = reg.mutate(self.root,self.payload(j,action='defer'),b['head'])
        self.assertEqual(reg.summary(self.root,c['head'])['counts']['journals'],2)

    def test_tampered_or_truncated_history(self):
        a = self.add(self.journal())
        _, db = reg.open_register(self.root)
        db.execute("UPDATE events SET digest=?",('1'*64,))
        db.close()
        with self.assertRaises(ValueError):
            reg.summary(self.root,a['head'])
        _, db = reg.open_register(self.root)
        db.execute('DELETE FROM events')
        db.close()
        with self.assertRaises(ValueError):
            reg.summary(self.root,a['head'])

    def test_private_register(self):
        path = self.root / 'source-editorial.sqlite'
        path.chmod(0o644)
        with self.assertRaises(ValueError):
            reg.summary(self.root,reg.ZERO)
        path.unlink()
        path.symlink_to(self.root / 'input.json')
        with self.assertRaises(ValueError):
            reg.summary(self.root,reg.ZERO)


if __name__ == '__main__':
    unittest.main()
