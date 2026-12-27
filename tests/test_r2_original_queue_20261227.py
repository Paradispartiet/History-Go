import importlib.util
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
SCRIPT=ROOT/'scripts/r2-original-queue-20261227.py'

def load():
    assert SCRIPT.is_file(),'bounded original mirror queue is missing'
    spec=importlib.util.spec_from_file_location('original_queue',SCRIPT)
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
    return mod

class OriginalQueueTests(unittest.TestCase):
    def test_queue_exact_union_and_no_production(self):
        m=load();rows,summary=m.inventory(ROOT)
        self.assertEqual(len(rows),402)
        self.assertEqual(len({r['key'] for r in rows}),402)
        self.assertEqual(sum(r['bytes'] for r in rows),148872792)
        self.assertEqual(summary['nature']['objects'],91)
        self.assertEqual(summary['licensed_place']['objects'],91)
        self.assertEqual(summary['commons_reviewed']['objects'],220)
        self.assertTrue(all('verified_url' not in r for r in rows))

    def test_sparse_paths_are_exact_and_safe(self):
        m=load();paths=m.sparse_paths(ROOT)
        self.assertEqual(len(paths),675)
        self.assertTrue(all(p.startswith(('/data/','/bilder/')) and not any(c in p for c in '*?[]!\\\r\n') for p in paths))
        self.assertEqual(len(set(paths)),len(paths))

    def test_three_scope_manifest_pins(self):
        m=load()
        with self.assertRaisesRegex(ValueError,'manifest digest'):
            m.parse_commons((ROOT/m.COMMONS_MANIFEST).read_bytes()+b' ')

    def test_pr_upload_rejected_without_network(self):
        with tempfile.TemporaryDirectory() as tmp:
            output=Path(tmp)/'forbidden.json'
            env=os.environ|{'GITHUB_EVENT_NAME':'pull_request','GITHUB_REF':'refs/pull/1/merge','GITHUB_REPOSITORY':'Paradispartiet/History-Go'}
            q=subprocess.run(['python3',str(SCRIPT),'--upload','--report',str(output)],env=env,capture_output=True,text=True)
            self.assertNotEqual(q.returncode,0);self.assertIn('main workflow_dispatch',q.stderr+q.stdout);self.assertFalse(output.exists())

    def test_workflow_runs_exact_queue_and_keeps_protected_gate(self):
        wf=(ROOT/'.github/workflows/r2-original-queue-20261227.yml').read_text()
        self.assertIn("github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'",wf)
        self.assertIn('environment: r2-media',wf)
        self.assertIn('group: r2-media-mirror-write',wf)
        self.assertIn('python3 tests/test_r2_original_queue_20261227.py',wf)
        self.assertIn('--sparse-paths',wf)
        self.assertIn('IfNoneMatch',wf)
        self.assertNotIn('  push:',wf)

if __name__=='__main__':unittest.main()
