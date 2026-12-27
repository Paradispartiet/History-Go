import hashlib
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
SCRIPT=ROOT/'scripts/r2-nature-originals-20261227.py'
MANIFEST=ROOT/'docs/R2_NATURE_ORIGINALS_20261227.json'

def load():
    assert SCRIPT.is_file(), 'exact uncompressed nature migration script is missing'
    spec=importlib.util.spec_from_file_location('nature_mirror',SCRIPT)
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
    return mod

class NatureMirrorTests(unittest.TestCase):
    def test_exact_original_inventory(self):
        mod=load()
        doc,rows=mod.inventory(ROOT)
        self.assertEqual(doc['path_count'],100)
        self.assertEqual(len(rows),91)
        self.assertEqual(sum(r['bytes'] for r in rows),49662932)
        self.assertEqual(sum(r['bytes'] for o in doc['objects'] for r in o['paths']),59643442)
        self.assertEqual(len({r['key'] for r in rows}),91)
        self.assertFalse(doc['production_enabled'])
        self.assertFalse(doc['approved_for_pages_exclusion'])
        self.assertTrue(doc['preserve_github_originals'])
        self.assertTrue(all('verified_url' not in r for r in rows))

    def test_changed_manifest_is_held(self):
        mod=load();raw=MANIFEST.read_bytes()
        with self.assertRaisesRegex(ValueError,'manifest digest'):
            mod.parse_manifest(raw+b' ')

    def test_pr_upload_denied_before_network_or_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            report=Path(tmp)/'forbidden.json'
            env=os.environ|{'GITHUB_EVENT_NAME':'pull_request','GITHUB_REF':'refs/pull/1/merge','GITHUB_REPOSITORY':'Paradispartiet/History-Go'}
            run=subprocess.run(['python3',str(SCRIPT),'--upload','--report',str(report)],env=env,capture_output=True,text=True)
            self.assertNotEqual(run.returncode,0)
            self.assertIn('main workflow_dispatch',run.stderr+run.stdout)
            self.assertFalse(report.exists())

    def test_existing_verified_objects_are_not_uploaded(self):
        m=load()
        rows=[{'path':'bilder/natur/a.webp','key':'hash/a.webp','sha256':'a'*64,'bytes':2,'content_type':'image/webp'},
              {'path':'bilder/natur/b.webp','key':'hash/b.webp','sha256':'b'*64,'bytes':3,'content_type':'image/webp'}]
        with patch.object(m,'public_probe',side_effect=['https://test.r2.dev/hash/a.webp',None,'https://test.r2.dev/hash/b.webp']) as probe, patch.object(m,'upload_rows',return_value=None) as upload:
            out=m.mirror_checked(ROOT,rows,'https://test.r2.dev')
        upload.assert_called_once_with(ROOT,[rows[1]])
        self.assertEqual([r['verified_url'] for r in out],['https://test.r2.dev/hash/a.webp','https://test.r2.dev/hash/b.webp'])

    def test_unexpected_public_probe_never_uploads(self):
        m=load();rows=[{'path':'x','key':'y'}]
        with patch.object(m,'public_probe',side_effect=ValueError('unexpected public response')),patch.object(m,'upload_rows') as upload:
            with self.assertRaises(ValueError):m.mirror_checked(ROOT,rows,'https://test.r2.dev')
            upload.assert_not_called()

    def test_workflow_keeps_manual_protected_gate(self):
        wf=(ROOT/'.github/workflows/r2-nature-originals-20261227.yml').read_text()
        self.assertIn("github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'",wf)
        self.assertIn('environment: r2-media',wf)
        self.assertIn('group: r2-media-mirror-write',wf)
        self.assertIn('cancel-in-progress: false',wf)
        self.assertNotIn('  push:',wf)
        self.assertIn('sparse-checkout-cone-mode: false',wf)
        self.assertEqual(wf.count('git fetch --depth=1 --filter=blob:none origin 565b5d2fd867c02e2676981c6650afcde5720bf1'),2)
        self.assertIn('IfNoneMatch',wf)

if __name__=='__main__':unittest.main()
