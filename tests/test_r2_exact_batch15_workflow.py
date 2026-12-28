from pathlib import Path
import unittest
import re

WORKFLOW = Path(__file__).resolve().parents[1] / ".github/workflows/r2-approved-batch15.yml"


class ExactBatchWorkflowTests(unittest.TestCase):
    def setUp(self):
        self.assertTrue(WORKFLOW.is_file(), "Dedicated exact-batch workflow missing")
        self.text = WORKFLOW.read_text(encoding="utf-8")

    def test_no_generic_dispatch_inputs_or_write_permission(self):
        self.assertIn("  workflow_dispatch:", self.text)
        self.assertNotRegex(self.text, r"\binputs\b")
        self.assertIn("  contents: read", self.text)
        self.assertNotRegex(self.text, r"permissions:\s*write-all|:\s*write\s*$")
        self.assertNotIn("pull_request_target", self.text)

    def test_exact_mirror_main_manual_only(self):
        mirror = self.text.split("\n  mirror:\n", 1)[1]
        self.assertIn("if: github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'", mirror)
        self.assertIn("needs: inventory", mirror)
        self.assertIn("environment: r2-media", mirror)
        self.assertIn("group: r2-media-mirror-write", mirror)
        self.assertIn("cancel-in-progress: false", mirror)
        self.assertEqual(len(re.findall(r"python3 scripts/r2-media-pilot.py --category godkjente-15-20261217 --upload", mirror)), 1)
        self.assertNotIn("--upload", self.text.split("\n  mirror:\n", 1)[0])
        self.assertIn("R2_ACCESS_KEY_ID", mirror)
        self.assertIn("R2_SECRET_ACCESS_KEY", mirror)
        self.assertNotRegex(mirror, r"\b(delete|remove)\b")


if __name__ == "__main__":
    unittest.main()
