import importlib.util
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
SCRIPT=ROOT/'scripts/r2-licensed-place-originals-20261227.py'
MANIFEST=ROOT/'docs/R2_LICENSED_PLACE_ORIGINALS_20261227.json'

def load():
    assert SCRIPT.is_file(),'exact licensed place migration script is missing'
    spec=importlib.util.spec_from_file_location('licensed_place',SCRIPT)
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
    return mod

class LicensedPlaceMirrorTests(unittest.TestCase):
    def test_exact_current_originals_and_credit(self):
        m=load();d,rows=m.inventory(ROOT)
        self.assertEqual(len(rows),91)
        self.assertEqual(sum(x['bytes'] for x in rows),42826224)
        self.assertEqual(len({x['key'] for x in rows}),91)
        self.assertTrue(all(x['attribution']['credit'] and x['attribution']['source'] and x['attribution']['license'] for x in rows))
        self.assertEqual(sum(x['content_type']=='image/png' for x in rows),1)
        self.assertFalse(d['production_enabled'])
        self.assertFalse(d['approved_for_pages_exclusion'])

    def test_manifest_tampering_is_rejected(self):
        m=load()
        with self.assertRaisesRegex(ValueError,'manifest digest'):m.parse_manifest(MANIFEST.read_bytes()+b' ')

    def test_pull_request_upload_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            report=Path(tmp)/'reject.json'
            env=os.environ|{'GITHUB_EVENT_NAME':'pull_request','GITHUB_REF':'refs/pull/1/merge','GITHUB_REPOSITORY':'Paradispartiet/History-Go'}
            r=subprocess.run(['python3',str(SCRIPT),'--upload','--report',str(report)],env=env,capture_output=True,text=True)
            self.assertNotEqual(r.returncode,0);self.assertIn('main workflow_dispatch',r.stderr+r.stdout);self.assertFalse(report.exists())

    def test_workflow_manual_gate_and_original_transfer(self):
        wf=(ROOT/'.github/workflows/r2-licensed-place-originals-20261227.yml').read_text()
        self.assertIn("github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'",wf)
        self.assertIn('environment: r2-media',wf);self.assertIn('group: r2-media-mirror-write',wf)
        self.assertNotIn('  push:',wf)
        self.assertIn('/scripts/r2-nature-originals-20261227.py',wf)
        self.assertIn('IfNoneMatch',wf)
        self.assertIn('python3 tests/test_r2_licensed_place_originals_20261227.py',wf)
        self.assertEqual(wf.count('/tests/test_r2_licensed_place_originals_20261227.py'), 2)
        self.assertIn("'tests/test_r2_licensed_place_originals_20261227.py'", wf)
        self.assertNotIn('test_r2_nature_originals_20261227.py',wf)

if __name__=='__main__':unittest.main()
