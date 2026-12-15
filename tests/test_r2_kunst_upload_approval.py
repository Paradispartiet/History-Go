import copy
import importlib.util
import json
from pathlib import Path
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("pilot", ROOT / "scripts/r2-media-pilot.py")
pilot = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pilot)


class KunstUploadApprovalTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = pilot.inventory(ROOT, "kunst-originalillustrasjoner")
        cls.approval = json.loads((ROOT / "docs/R2_KUNST_PUBLIC_DISTRIBUTION_APPROVAL_20261215.json").read_text(encoding="utf-8"))

    def test_exact_five_and_mocked_upload(self):
        self.assertEqual(len(self.rows), 5)
        self.assertEqual(sum(x["bytes"] for x in self.rows), 2673556)
        with patch.object(pilot, "upload", return_value=self.rows) as upload:
            self.assertEqual(pilot.authorized_upload(ROOT, "kunst-originalillustrasjoner", self.rows), self.rows)
            upload.assert_called_once_with(ROOT, self.rows)

    def test_full_kunst_and_other_unapproved_groups_never_upload(self):
        for category in ("kunst", "religion", "historie"):
            with self.subTest(category=category), patch.object(pilot, "upload") as upload:
                with self.assertRaises(ValueError):
                    pilot.authorized_upload(ROOT, category, self.rows)
                upload.assert_not_called()

    def test_mismatched_authorization_fails(self):
        for field, value in (("approved_for_upload", False), ("preserve_github_originals", False),
                             ("approved_for_pages_exclusion", True), ("production_enabled", True),
                             ("physical_ipad_acceptance", True), ("user_statement", ""),
                             ("category", "kunst"), ("total_bytes", 1)):
            with self.subTest(field=field), self.assertRaises(ValueError):
                pilot.validate_kunst_upload_approval(self.rows, {**self.approval, field: value})

    def test_changed_hash_path_size_mime_or_key_fails(self):
        for field, value in (("sha256", "0"*64), ("path", "bilder/merker/other.webp"),
                             ("bytes", 1), ("content_type", "image/png"), ("key", "other")):
            rows = copy.deepcopy(self.rows)
            rows[0][field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                pilot.validate_kunst_upload_approval(rows, self.approval)

    def test_duplicate_missing_extra_or_changed_id_fails(self):
        for rows in (self.rows[:-1], self.rows + [self.rows[0]]):
            with self.assertRaises(ValueError):
                pilot.validate_kunst_upload_approval(rows, self.approval)
        for field, value in (("id", "parent"), ("path", self.approval["images"][1]["path"])):
            approval = copy.deepcopy(self.approval)
            approval["images"][0][field] = value
            with self.assertRaises(ValueError):
                pilot.validate_kunst_upload_approval(self.rows, approval)


if __name__ == "__main__":
    unittest.main()
