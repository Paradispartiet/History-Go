import importlib.util
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
SCRIPT=ROOT/'scripts/r2-nature-expanded-20261227.py'
MANIFEST=ROOT/'docs/R2_NATURE_EXPANDED_20261227.json'

def load():
    assert SCRIPT.is_file(), '58-original mirror implementation missing'
    spec=importlib.util.spec_from_file_location('expanded',SCRIPT)
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
    return mod

class ExpandedOriginals(unittest.TestCase):
    def test_exact_inventory(self):
        m=load()
        rows=m.inventory(ROOT)
        self.assertEqual(len(rows),58)
        self.assertEqual(sum(r['bytes'] for r in rows),27888124)
        self.assertEqual(len({r['key'] for r in rows}),58)
        self.assertEqual(len({r['sha256'] for r in rows}),58)
        self.assertTrue(all(r['aliases']==[r['path']] for r in rows))
        self.assertTrue(all('verified_url' not in r for r in rows))
        self.assertEqual(len(m.sparse_paths(ROOT)),116)
    def test_manifest_change_denied(self):
        m=load()
        with self.assertRaisesRegex(ValueError,'manifest digest'):
            m.parse_manifest(MANIFEST.read_bytes()+b' ')
    def test_pr_upload_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            out=Path(tmp)/'forbidden.json'
            env=os.environ|{'GITHUB_EVENT_NAME':'pull_request','GITHUB_REF':'refs/pull/1/merge','GITHUB_REPOSITORY':'Paradispartiet/History-Go'}
            result=subprocess.run(['python3',str(SCRIPT),'--upload','--report',str(out)],env=env,capture_output=True,text=True)
            self.assertNotEqual(result.returncode,0)
            self.assertIn('main workflow_dispatch',result.stderr+result.stdout)
            self.assertFalse(out.exists())
    def test_protected_workflow(self):
        wf=(ROOT/'.github/workflows/r2-nature-expanded-20261227.yml').read_text()
        self.assertIn("github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'",wf)
        self.assertIn('environment: r2-media',wf)
        self.assertIn('group: r2-media-mirror-write',wf)
        self.assertIn('cancel-in-progress: false',wf)
        self.assertNotIn('  push:',wf)
        self.assertEqual(wf.count('git fetch --depth=1 --filter=blob:none origin 565b5d2fd867c02e2676981c6650afcde5720bf1'),2)
        self.assertIn('IfNoneMatch',wf)
        self.assertIn('python3 tests/test_r2_nature_expanded_20261227.py',wf)
        self.assertNotIn('tests/test_r2_original_queue_20261227.py',wf)

if __name__=='__main__':unittest.main()
