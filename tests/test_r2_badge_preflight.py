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


    def test_promote_kunst_exact_scope_and_preserve_historical_evidence(self):
        import copy
        import json
        root = Path(__file__).resolve().parents[1]
        approval = json.loads((root / "docs/R2_KUNST_PUBLIC_DISTRIBUTION_APPROVAL_20261215.json").read_text())
        transfer = json.loads((root / "docs/R2_MEDIA_KUNST_TRANSFER_20261215.json").read_text())
        historical = json.loads((root / "docs/R2_KUNST_ARTWORK_EVIDENCE_20261212.json").read_text())
        evidence = [{**row, "evidence_file": "docs/R2_KUNST_ARTWORK_EVIDENCE_20261212.json"}
                    for row in historical["files"]]
        before = copy.deepcopy(evidence)
        pending, promoted = module.promote_verified_kunst(evidence, transfer, approval)
        self.assertEqual((len(pending), len(promoted)), (6, 5))
        self.assertEqual(evidence, before)
        self.assertEqual(sum(row["bytes"] for row in promoted), 2673556)
        self.assertTrue(all(row["historical_review"] in before for row in promoted))
        for field, value in (("sha256", "b" * 64), ("bytes", 1),
                             ("verified_url", "https://invalid.example/"),
                             ("key", "wrong")):
            bad = copy.deepcopy(transfer)
            bad["images"][0][field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                module.promote_verified_kunst(evidence, bad, approval)
        with self.assertRaises(ValueError):
            module.promote_verified_kunst(evidence[:-1] if evidence[-1]["path"] in
                {r["path"] for r in transfer["images"]} else
                [r for r in evidence if r["path"] != transfer["images"][0]["path"]],
                transfer, approval)


if __name__ == "__main__":
    unittest.main()
