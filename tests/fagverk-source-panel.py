import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('panel', ROOT / 'scripts/fagverk-source-panel.py')
panel = importlib.util.module_from_spec(spec)
spec.loader.exec_module(panel)
reg = panel.reg
acquire = reg.acquire
PLAN = json.loads(acquire.PLAN.read_text())
CANDIDATE = (ROOT / PLAN['candidate']).read_bytes()


def fixture(root):
    docs = {sid: ('<main>' + ''.join('<p>' + a['anchor'] + '</p>' for a in PLAN['anchors'] if a['sourceId'] == sid) + '</main>').encode() for sid in acquire.URLS}
    old = acquire.build_evidence(CANDIDATE, PLAN, docs)
    data = (json.dumps(old, ensure_ascii=False, separators=(',', ':')) + '\n').encode()
    p = root / 'input.json'
    p.write_bytes(data)
    p.chmod(0o600)
    baseline = acquire.sha(data)
    reg.store.archive(root, p, baseline)
    docs['nist-tn1297-2'] += b'<!-- drift -->'
    recheck = reg.editorial.mod
    report = recheck.recheck(root, baseline, lambda url: docs[next(s for s,u in acquire.URLS.items() if u == url)], '2026-12-21T00:00:00+00:00')
    journal = recheck.journal(root, report)
    _, db = reg.open_register(root, create=True)
    db.close()
    a = reg.mutate(root, {'type':'journal','journal':journal}, reg.ZERO)
    p = {'type':'decision','journal':journal,'product':'mu-a1','action':'needs-revision','reviewer':'test','reason':'Earlier review <script>literal</script>','expectedPrevious':reg.ZERO}
    b = reg.mutate(root,p,a['head'])
    return b['head'],journal


class PanelTest(unittest.TestCase):
    def setUp(self):
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.root = Path(d.name)
        self.head,self.journal = fixture(self.root)

    def test_export_and_import(self):
        out = panel.export_panel(self.root,self.head)
        self.assertEqual(panel.export_panel(self.root,self.head)['status'],'already-recorded')
        html = (self.root / out['file']).read_text()
        self.assertNotIn('Earlier review <script>',html)
        self.assertIn('Earlier review \\u003cscript',html)
        snapshot = reg.summary(self.root,self.head)
        item = snapshot['journals'][0]['products'][0]
        packet = {'schema':'hg-fagverk-source-panel-decision-v1','expectedHead':self.head,'payload':{'type':'decision','journal':self.journal,'product':item['id'],'action':'defer','reviewer':'test','reason':'New review','expectedPrevious':item['expectedPrevious']}}
        path = self.root / 'decision.json'
        path.write_text(json.dumps(packet))
        path.chmod(0o600)
        result = panel.import_decision(self.root,self.head,path)
        self.assertEqual(reg.summary(self.root,result['head'])['counts']['decisions'],2)
        with self.assertRaises(ValueError):
            panel.import_decision(self.root,result['head'],path)
        with self.assertRaises(ValueError):
            panel.import_decision(self.root,self.head,path)

    def test_reject_invalid_packet(self):
        path = self.root / 'decision.json'
        path.write_text(json.dumps({'schema':'hg-fagverk-source-panel-decision-v1','expectedHead':self.head,'payload':{'type':'journal','journal':self.journal}}))
        path.chmod(0o600)
        with self.assertRaises(ValueError):
            panel.import_decision(self.root,self.head,path)
        path.chmod(0o644)
        with self.assertRaises(ValueError):
            panel.import_decision(self.root,self.head,path)


if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == '--fixture':
        root = Path(sys.argv[2])
        head,journal = fixture(root)
        out = panel.export_panel(root,head)
        print(json.dumps({'head':head,'journal':journal,'file':str(root / out['file'])}))
    else:
        unittest.main()
