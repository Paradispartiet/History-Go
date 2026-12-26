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


class Batch15ApprovalTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.approval = json.loads((ROOT / pilot.BATCH15_APPROVAL).read_text(encoding="utf-8"))
        cls.rows = pilot.inventory(ROOT, pilot.BATCH15_SCOPE)

    def test_exact_approved_upload_only(self):
        self.assertEqual(len(self.rows), 15)
        self.assertEqual(sum(x["bytes"] for x in self.rows), 7798688)
        self.assertFalse({x["path"] for x in self.rows} &
                         {x["path"] for x in pilot.inventory(ROOT, "kunst-originalillustrasjoner")})
        with patch.object(pilot, "upload", return_value=self.rows) as upload:
            self.assertEqual(pilot.authorized_upload(ROOT, pilot.BATCH15_SCOPE, self.rows), self.rows)
            upload.assert_called_once_with(ROOT, self.rows)

    def test_full_categories_never_upload(self):
        for category in ("vitenskap", "kunst", "by", "film_tv"):
            with self.subTest(category=category), patch.object(pilot, "upload") as upload:
                with self.assertRaises(ValueError):
                    pilot.authorized_upload(ROOT, category, self.rows)
                upload.assert_not_called()

    def test_wrong_approval_flags_and_scope_fail(self):
        for field, value in (("approved_for_upload", False), ("preserve_github_originals", False),
                             ("approved_for_pages_exclusion", True), ("production_enabled", True),
                             ("physical_ipad_acceptance", True), ("user_statement", ""),
                             ("category", "kunst"), ("source_commit", "0"*40), ("total_bytes", 1)):
            with self.subTest(field=field), self.assertRaises(ValueError):
                pilot.validate_batch15_approval(ROOT, {**self.approval, field: value})

    def test_changed_image_identity_or_metadata_fail(self):
        for field, value in (("category", "musikk"), ("id", "other"), ("path", "../other.webp"),
                             ("bytes", 1), ("sha256", "0"*64), ("git_blob", "0"*40),
                             ("content_type", "image/png"), ("key", "other")):
            approval = copy.deepcopy(self.approval)
            approval["images"][0][field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                pilot.validate_batch15_approval(ROOT, approval)

    def test_missing_duplicate_extra_rows_never_upload(self):
        changed = copy.deepcopy(self.rows)
        changed[0]["sha256"] = "0"*64
        for rows in (self.rows[:-1], self.rows + [self.rows[0]], changed):
            with self.subTest(count=len(rows)), patch.object(pilot, "upload") as upload:
                with self.assertRaises(ValueError):
                    pilot.authorized_upload(ROOT, pilot.BATCH15_SCOPE, rows)
                upload.assert_not_called()
        for records in (self.approval["images"][:-1], self.approval["images"] + [self.approval["images"][0]]):
            with self.assertRaises(ValueError):
                pilot.validate_batch15_approval(ROOT, {**self.approval, "images": records})


if __name__ == "__main__":
    unittest.main()
