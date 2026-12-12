import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("preflight", Path(__file__).resolve().parents[1] / "scripts/r2-badge-preflight.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def asset(name, digest="a" * 64):
    return {"path": "bilder/merker/" + name, "category": "test", "sha256": digest,
            "bytes": 123, "content_type": "image/png" if name.endswith(".PNG") else "image/webp",
            "key": f"media/v1/{digest}/{name}"}


def prior(row, **changes):
    return {"path": row["path"], "evidence_file": "docs/test.json", **changes}


class ReconcileTests(unittest.TestCase):
    def setUp(self):
        self.old = asset("old.webp")
        self.new = asset("new.PNG")
        self.transfer = prior(self.old, sha256=self.old["sha256"], bytes=123)
        self.evidence = prior(self.new, registered_sha256=self.new["sha256"])

    def run_reconcile(self, active=None, transfers=None, evidence=None):
        return module.reconcile([self.old, self.new] if active is None else active,
                                [self.transfer] if transfers is None else transfers,
                                [self.evidence] if evidence is None else evidence)

    def test_matching_digest_does_not_authorize_upload(self):
        rows = self.run_reconcile()
        self.assertTrue(all(row["integrity"] == "matched_previous_digest" for row in rows))
        self.assertTrue(all(row["approved_for_new_upload"] is False for row in rows))
        self.assertTrue(all(row["approved_for_pages_exclusion"] is False for row in rows))
        self.assertEqual({row["transfer_status"] for row in rows},
                         {"previous_transfer_documented", "not_transferred_in_evidence"})

    def test_missing_prior_hash_is_not_an_independent_match(self):
        rows = self.run_reconcile(evidence=[prior(self.new)])
        new = next(row for row in rows if row["path"] == self.new["path"])
        self.assertEqual(new["integrity"], "fresh_digest_no_prior_baseline")
        self.assertFalse(new["approved_for_new_upload"])

    def test_hash_size_mime_and_key_mismatches_fail(self):
        for changes in ({"registered_sha256": "b" * 64}, {"registered_bytes": 124},
                        {"content_type": "image/webp"}, {"key": "wrong"}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                self.run_reconcile(evidence=[{**self.evidence, **changes}])

    def test_missing_duplicate_or_overlapping_evidence_fails(self):
        for evidence in ([], [self.evidence, self.evidence], [self.evidence, self.transfer]):
            with self.subTest(evidence=evidence), self.assertRaises(ValueError):
                self.run_reconcile(evidence=evidence)

    def test_stale_transfer_digest_and_invalid_inventory_fail(self):
        with self.assertRaises(ValueError):
            self.run_reconcile(transfers=[prior(self.old, sha256="b" * 64)])
        for changes in ({"content_type": "image/webp"}, {"bytes": 0},
                        {"key": "../other"}, {"verified_url": "not-an-inventory"}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                self.run_reconcile(active=[self.old, {**self.new, **changes}])


if __name__ == "__main__":
    unittest.main()
