import copy
import importlib.util
import json
from pathlib import Path
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('acquire', ROOT / 'scripts/acquire-fagverk-measurement-sources.py')
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
PLAN = json.loads(mod.PLAN.read_text())
CANDIDATE = (ROOT / PLAN['candidate']).read_bytes()


class EvidenceTest(unittest.TestCase):
    def docs(self):
        # Synthetic HTML: these tests prove binding and parsing, not live source availability.
        return {sid: ('<main>' + ''.join('<p>' + a['anchor'] + '</p>' for a in PLAN['anchors'] if a['sourceId'] == sid) + '</main>').encode() for sid in mod.URLS}

    def test_full_binding_and_integrity(self):
        docs = self.docs()
        evidence = mod.build_evidence(CANDIDATE, PLAN, docs)
        self.assertEqual(evidence['counts'], {'sources': 5, 'claims': 5, 'claimSourceBindings': 9})
        self.assertFalse(evidence['publicationAllowed'])
        self.assertFalse(evidence['independentApproval'])
        self.assertFalse(evidence['registerImportAllowed'])
        for source in evidence['sources']:
            self.assertEqual(source['sha256'], mod.sha(docs[source['id']]))

    def test_missing_and_tampered_inputs(self):
        docs = self.docs()
        docs['nist-tn1297-4'] = b'<p>missing</p>'
        with self.assertRaisesRegex(ValueError, 'Missing or excessive anchor'):
            mod.build_evidence(CANDIDATE, PLAN, docs)
        plan = copy.deepcopy(PLAN)
        plan['anchors'].pop()
        with self.assertRaisesRegex(ValueError, 'Missing claim-source'):
            mod.build_evidence(CANDIDATE, plan, self.docs())
        plan = copy.deepcopy(PLAN)
        plan['sources'][0]['url'] = 'https://example.invalid'
        with self.assertRaisesRegex(ValueError, 'Source plan changed'):
            mod.build_evidence(CANDIDATE, plan, self.docs())

    def test_network_scope_and_hidden_content(self):
        with patch.object(mod, 'build_opener') as opener:
            with self.assertRaisesRegex(ValueError, 'URL not allowed'):
                mod.fetch_source('https://example.invalid')
            opener.assert_not_called()
        docs = self.docs()
        docs['nist-tn1297-4'] = b'<script>scientific judgment data provided in calibration and other reports</script>'
        with self.assertRaisesRegex(ValueError, 'Missing or excessive anchor'):
            mod.build_evidence(CANDIDATE, PLAN, docs)


if __name__ == '__main__':
    unittest.main()
