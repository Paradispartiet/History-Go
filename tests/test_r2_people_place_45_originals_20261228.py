import importlib.util,json,os,subprocess,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
SCRIPT=ROOT/'scripts/r2-people-place-45-originals-20261228.py'
MANIFEST=ROOT/'docs/R2_PEOPLE_PLACE_45_ORIGINALS_20261228.json'
WORKFLOW=ROOT/'.github/workflows/r2-people-place-45-originals-20261228.yml'
def load():
    assert SCRIPT.is_file(),'45-image mirror implementation missing'
    spec=importlib.util.spec_from_file_location('pp45',SCRIPT)
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
class Originals(unittest.TestCase):
    def test_exact_inventory(self):
        m=load();rows=m.inventory(ROOT)
        self.assertEqual(len(rows),45);self.assertEqual(sum(r['bytes'] for r in rows),29054462)
        self.assertEqual(len({r['sha256'] for r in rows}),45)
        self.assertEqual(len({r['key'] for r in rows}),45)
        self.assertEqual(len(m.sparse_paths(ROOT)),100)
        self.assertEqual(sum(r['content_type']=='image/jpeg' for r in rows),8)
    def test_manifest_digest_denied(self):
        with self.assertRaisesRegex(ValueError,'manifest digest'):load().parse_manifest(MANIFEST.read_bytes()+b' ')
    def mutate(self,fn,msg):
        m=load();d=m.parse_manifest(MANIFEST.read_bytes());fn(d)
        with patch.object(m,'parse_manifest',return_value=d),self.assertRaisesRegex(ValueError,msg):m.inventory(ROOT)
    def test_stale_input_denied(self):
        self.mutate(lambda d:d['exact_git_inputs'].__setitem__('js/ui/person-popup-v2.js','0'*40),'Git bytes differ')
    def test_source_license_denied(self):
        self.mutate(lambda d:d['rows'][0].__setitem__('remote_license_label','All rights reserved'),'Source license')
    def test_changed_credit_denied(self):
        self.mutate(lambda d:d['rows'][0]['meta'].__setitem__('credit','incorrect'),'Place owner metadata')
    def test_missing_transformation_denied(self):
        self.mutate(lambda d:d['rows'][0]['meta'].__setitem__('transformation',''),'Transformation')
    def test_owner_mismatch_denied(self):
        self.mutate(lambda d:d['rows'][0].__setitem__('id','not_the_place'),'Place owner metadata')
    def test_upload_denied_on_pr(self):
        with tempfile.TemporaryDirectory() as tmp:
            report=Path(tmp)/'denied.json'
            r=subprocess.run(['python3',str(SCRIPT),'--upload','--report',str(report)],env=os.environ|{'GITHUB_EVENT_NAME':'pull_request','GITHUB_REF':'refs/pull/1/merge','GITHUB_REPOSITORY':'Paradispartiet/History-Go'},capture_output=True,text=True)
            self.assertNotEqual(r.returncode,0);self.assertIn('main workflow_dispatch',r.stderr+r.stdout);self.assertFalse(report.exists())
    def test_protected_workflow(self):
        m=load();s=WORKFLOW.read_text()
        for t in ["github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'",'environment: r2-media','group: r2-media-mirror-write','cancel-in-progress: false','IfNoneMatch','node tests/r2-people-place-45-credit.cjs']:
            self.assertIn(t,s)
        self.assertNotIn('  push:',s);self.assertEqual(s.count('git fetch --depth=1 --filter=blob:none origin '+m.SOURCE),2)
if __name__=='__main__':unittest.main()
