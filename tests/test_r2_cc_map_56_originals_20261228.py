import importlib.util
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
SCRIPT=ROOT/'scripts/r2-cc-map-56-originals-20261228.py'
MANIFEST=ROOT/'docs/R2_CC_MAP_56_ORIGINALS_20261228.json'
WF=ROOT/'.github/workflows/r2-cc-map-56-originals-20261228.yml'
def load():
    assert SCRIPT.is_file(),'56-original mirror implementation missing'
    spec=importlib.util.spec_from_file_location('cc_map_56',SCRIPT)
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
class MapOriginalsTests(unittest.TestCase):
    def test_exact_inventory(self):
        m=load();rows=m.inventory(ROOT)
        self.assertEqual(len(rows),56)
        self.assertEqual(len({r['key'] for r in rows}),56)
        self.assertEqual(len({r['sha256'] for r in rows}),56)
        self.assertEqual(sum(r['bytes'] for r in rows),3109904)
        self.assertEqual(len(m.sparse_paths(ROOT)),172)
        self.assertTrue(all('verified_url' not in r for r in rows))
    def test_manifest_tamper_denied(self):
        m=load()
        with self.assertRaisesRegex(ValueError,'manifest digest'):
            m.parse_manifest(MANIFEST.read_bytes()+b' ')
    def test_pinned_renderer_change_denied(self):
        m=load();d=m.parse_manifest(MANIFEST.read_bytes());d['exact_git_inputs']['js/ui/place-map-logos.js']='0'*40
        with patch.object(m,'parse_manifest',return_value=d),self.assertRaisesRegex(ValueError,'Git bytes differ'):
            m.inventory(ROOT)
    def test_unsupported_public_domain_target_denied(self):
        m=load();d=m.parse_manifest(MANIFEST.read_bytes());d['rows'][0]['license']='Public domain'
        with patch.object(m,'parse_manifest',return_value=d),self.assertRaisesRegex(ValueError,'Map license'):
            m.inventory(ROOT)
    def test_source_license_tamper_denied(self):
        m=load();d=m.parse_manifest(MANIFEST.read_bytes());d['rows'][0]['sourceProof'][0]['license']='All rights reserved'
        with patch.object(m,'parse_manifest',return_value=d),self.assertRaisesRegex(ValueError,'Source license'):
            m.inventory(ROOT)
    def test_upload_denied_on_pull_request(self):
        with tempfile.TemporaryDirectory() as tmp:
            report=Path(tmp)/'forbidden.json'
            env=os.environ|{'GITHUB_EVENT_NAME':'pull_request','GITHUB_REF':'refs/pull/1/merge','GITHUB_REPOSITORY':'Paradispartiet/History-Go'}
            r=subprocess.run(['python3',str(SCRIPT),'--upload','--report',str(report)],env=env,capture_output=True,text=True)
            self.assertNotEqual(r.returncode,0);self.assertIn('main workflow_dispatch',r.stderr+r.stdout);self.assertFalse(report.exists())
    def test_protected_workflow(self):
        m=load();s=WF.read_text()
        self.assertIn("github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'",s)
        self.assertIn('environment: r2-media',s)
        self.assertIn('group: r2-media-mirror-write',s)
        self.assertIn('cancel-in-progress: false',s)
        self.assertNotIn('  push:',s)
        self.assertEqual(s.count('git fetch --depth=1 --filter=blob:none origin '+m.SOURCE),2)
        self.assertIn('IfNoneMatch',s)
        self.assertIn('node tests/r2-cc-map-56-credit.cjs',s)
if __name__=='__main__':unittest.main()
