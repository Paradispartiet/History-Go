import importlib.util
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
SCRIPT=ROOT/'scripts/r2-combined-151-originals-20261227.py'
MANIFEST=ROOT/'docs/R2_PEOPLE_COMMONS_ORIGINALS_20261227.json'

def load():
    assert SCRIPT.is_file(), 'combined original inventory implementation missing'
    spec=importlib.util.spec_from_file_location('combined151',SCRIPT)
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
    return m

class CombinedOriginalsTests(unittest.TestCase):
    def test_exact_inventory(self):
        m=load();rows,groups=m.inventory(ROOT)
        self.assertEqual(len(rows),151)
        self.assertEqual(len({r['sha256'] for r in rows}),151)
        self.assertEqual(len({r['key'] for r in rows}),151)
        self.assertEqual(sum(r['bytes'] for r in rows),59124228)
        self.assertEqual(groups['criciuma_art'],{'objects':70,'bytes':26629444})
        self.assertEqual(groups['people_commons'],{'objects':81,'bytes':32494784})
        self.assertTrue(all('verified_url' not in r for r in rows))
        self.assertEqual(len(m.sparse_paths(ROOT)),301)
    def test_changed_people_manifest_denied(self):
        m=load()
        with self.assertRaisesRegex(ValueError,'manifest digest'):
            m.parse_manifest(MANIFEST.read_bytes()+b' ')
    def test_unmodified_original_sha1_must_match(self):
        m=load();doc=m.parse_manifest(MANIFEST.read_bytes())
        row=next(r for r in doc['rows'] if r.get('source_sha1_exact'))
        row['remote_sha1']='0'*40
        with patch.object(m,'parse_manifest',return_value=doc):
            with self.assertRaisesRegex(ValueError,'Unmodified Commons original SHA-1 differs'):
                m.people_inventory(ROOT)
    def test_pr_upload_denied(self):
        with tempfile.TemporaryDirectory() as tmp:
            report=Path(tmp)/'forbidden.json'
            env=os.environ|{'GITHUB_EVENT_NAME':'pull_request','GITHUB_REF':'refs/pull/1/merge','GITHUB_REPOSITORY':'Paradispartiet/History-Go'}
            run=subprocess.run(['python3',str(SCRIPT),'--upload','--report',str(report)],env=env,capture_output=True,text=True)
            self.assertNotEqual(run.returncode,0)
            self.assertIn('main workflow_dispatch',run.stderr+run.stdout)
            self.assertFalse(report.exists())
    def test_workflow_gate(self):
        wf=(ROOT/'.github/workflows/r2-combined-151-originals-20261227.yml').read_text()
        self.assertIn("github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'",wf)
        self.assertIn('environment: r2-media',wf)
        self.assertIn('group: r2-media-mirror-write',wf)
        self.assertIn('cancel-in-progress: false',wf)
        self.assertNotIn('  push:',wf)
        self.assertEqual(wf.count('git fetch --depth=1 --filter=blob:none origin 17dac246855c673037672ec9ad478f103b3abb83'),2)
        self.assertIn('IfNoneMatch',wf)
        self.assertIn('python3 tests/test_r2_combined_151_originals_20261227.py',wf)
        self.assertIn('node tests/r2-people-original-credit.cjs',wf)

if __name__=='__main__':unittest.main()
