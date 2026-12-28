import importlib.util
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
SCRIPT=ROOT/'scripts/r2-combined-73-originals-20261228.py'
MANIFEST=ROOT/'docs/R2_COLLECTION_MAP_ORIGINALS_20261228.json'
WORKFLOW=ROOT/'.github/workflows/r2-combined-73-originals-20261228.yml'

def load():
    assert SCRIPT.is_file(),'73-original mirror implementation missing'
    spec=importlib.util.spec_from_file_location('combined73',SCRIPT)
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
    return m

class CombinedOriginalsTests(unittest.TestCase):
    def test_inventory_exact(self):
        m=load();rows,stats=m.inventory(ROOT)
        self.assertEqual(len(rows),73)
        self.assertEqual(len({r['sha256'] for r in rows}),73)
        self.assertEqual(len({r['key'] for r in rows}),73)
        self.assertEqual(sum(r['bytes'] for r in rows),12845133)
        self.assertEqual(sum(len(r['aliases']) for r in rows),78)
        self.assertEqual(sum(r['bytes']*len(r['aliases']) for r in rows),13618313)
        self.assertEqual({k:v['objects'] for k,v in stats.items()},{'commons':39,'project_illustrations':22,'map_project_art':12})
        self.assertEqual(len(m.sparse_paths(ROOT)),172)
        self.assertTrue(all('verified_url' not in r for r in rows))
    def test_digest_tamper_denied(self):
        m=load()
        with self.assertRaisesRegex(ValueError,'manifest digest'):
            m.parse_manifest(MANIFEST.read_bytes()+b' ')
    def test_pin_tamper_denied(self):
        m=load();d=m.parse_manifest(MANIFEST.read_bytes())
        d['exact_git_inputs']['js/ui/place-map-logos.js']='0'*40
        with patch.object(m,'parse_manifest',return_value=d), self.assertRaisesRegex(ValueError,'Git bytes differ'):
            m.inventory(ROOT)
    def test_alias_wrong_representative_denied(self):
        m=load();d=m.parse_manifest(MANIFEST.read_bytes())
        d['collection_source_manifest']['aliases'][0]['representative']='bilder/absent.webp'
        with patch.object(m,'parse_manifest',return_value=d),self.assertRaisesRegex(ValueError,'Alias representative'):
            m.inventory(ROOT)
    def test_map_review_tamper_denied(self):
        m=load();d=m.parse_manifest(MANIFEST.read_bytes())
        d['map_rows'][0]['credit']['reviewNote']='replaced'
        with patch.object(m,'parse_manifest',return_value=d),self.assertRaisesRegex(ValueError,'Map review'):
            m.inventory(ROOT)
    def test_upload_not_allowed_from_pr(self):
        with tempfile.TemporaryDirectory() as tmp:
            report=Path(tmp)/'forbidden.json'
            env=os.environ|{'GITHUB_EVENT_NAME':'pull_request','GITHUB_REF':'refs/pull/1/merge','GITHUB_REPOSITORY':'Paradispartiet/History-Go'}
            p=subprocess.run(['python3',str(SCRIPT),'--upload','--report',str(report)],env=env,capture_output=True,text=True)
            self.assertNotEqual(p.returncode,0)
            self.assertIn('main workflow_dispatch',p.stderr+p.stdout)
            self.assertFalse(report.exists())
    def test_protected_workflow(self):
        m=load();wf=WORKFLOW.read_text()
        self.assertIn("github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'",wf)
        self.assertIn('environment: r2-media',wf)
        self.assertIn('group: r2-media-mirror-write',wf)
        self.assertIn('cancel-in-progress: false',wf)
        self.assertNotIn('  push:',wf)
        self.assertEqual(wf.count('git fetch --depth=1 --filter=blob:none origin '+m.SOURCE),2)
        self.assertIn('IfNoneMatch',wf)
        self.assertIn('python3 tests/test_r2_combined_73_originals_20261228.py',wf)
        self.assertIn('node tests/r2-collections-map-73-credit.cjs',wf)
if __name__=='__main__':unittest.main()
