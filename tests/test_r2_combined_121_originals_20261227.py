import importlib.util
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
SCRIPT=ROOT/'scripts/r2-combined-121-originals-20261227.py'
MANIFEST=ROOT/'docs/R2_COMBINED_121_ORIGINALS_20261227.json'

def load():
    assert SCRIPT.is_file(),'121-original exact mirror implementation missing'
    spec=importlib.util.spec_from_file_location('combined121',SCRIPT)
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
    return m

class CombinedOriginalTests(unittest.TestCase):
    def test_inventory_exact_scope_and_size(self):
        m=load();rows,stats=m.inventory(ROOT)
        self.assertEqual(len(rows),121)
        self.assertEqual(len({r['sha256'] for r in rows}),121)
        self.assertEqual(len({r['key'] for r in rows}),121)
        self.assertEqual(sum(r['bytes'] for r in rows),76798980)
        self.assertEqual(stats,{'people_commons':{'objects':74,'bytes':61785060},'people_editorial':{'objects':17,'bytes':11633300},'collections_commons':{'objects':23,'bytes':2500560},'place_project_art':{'objects':7,'bytes':880060}})
        self.assertTrue(all('verified_url' not in x for x in rows))
        self.assertTrue(all(x['key']==f"media/v1/{x['sha256']}/{Path(x['path']).name}" for x in rows))
    def test_exact_manifest_and_scope_flags(self):
        m=load()
        with self.assertRaisesRegex(ValueError,'manifest digest'):
            m.parse_manifest(MANIFEST.read_bytes()+b' ')
    def test_renderer_change_is_rejected(self):
        m=load();doc=m.parse_manifest(MANIFEST.read_bytes())
        doc['renderers']['js/ui/person-popup-v2.js']='0'*40
        with patch.object(m,'parse_manifest',return_value=doc):
            with self.assertRaisesRegex(ValueError,'Git blob mismatch'):
                m.inventory(ROOT)
    def test_source_and_review_fail_closed(self):
        m=load();doc=m.parse_manifest(MANIFEST.read_bytes())
        doc['groups']['people_editorial'][0]['meta']['reviewStatus']='draft'
        with self.assertRaisesRegex(ValueError,'Editorial ownership'):
            m.validate_people_rights(doc['groups']['people_editorial'][0],False)
        doc['groups']['people_commons'][0]['remote_artist']='Different photographer'
        with self.assertRaisesRegex(ValueError,'Commons artist'):
            m.validate_people_rights(doc['groups']['people_commons'][0],True)
    def test_derivative_without_modification_rejected(self):
        m=load();doc=m.parse_manifest(MANIFEST.read_bytes())
        r=next(x for x in doc['groups']['people_commons'] if not x['source_sha1_exact'])
        r['meta'].pop('modification',None)
        with self.assertRaisesRegex(ValueError,'Modification'):
            m.validate_people_rights(r,True)
    def test_pr_upload_denied(self):
        with tempfile.TemporaryDirectory() as tmp:
            report=Path(tmp)/'forbidden.json'
            env=os.environ|{'GITHUB_EVENT_NAME':'pull_request','GITHUB_REF':'refs/pull/1/merge','GITHUB_REPOSITORY':'Paradispartiet/History-Go'}
            run=subprocess.run(['python3',str(SCRIPT),'--upload','--report',str(report)],env=env,capture_output=True,text=True)
            self.assertNotEqual(run.returncode,0)
            self.assertIn('main workflow_dispatch',run.stderr+run.stdout)
            self.assertFalse(report.exists())
    def test_protected_workflow(self):
        wf=(ROOT/'.github/workflows/r2-combined-121-originals-20261227.yml').read_text()
        self.assertIn("github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'",wf)
        self.assertIn('environment: r2-media',wf)
        self.assertIn('group: r2-media-mirror-write',wf)
        self.assertIn('cancel-in-progress: false',wf)
        self.assertNotIn('  push:',wf)
        self.assertEqual(wf.count('git fetch --depth=1 --filter=blob:none origin 6df1e23be7dd46f5a87c8e06706ba3a0d8bb83df'),2)
        self.assertIn('IfNoneMatch',wf)
        self.assertIn('node tests/r2-combined-121-credit.cjs',wf)

if __name__=='__main__':unittest.main()
