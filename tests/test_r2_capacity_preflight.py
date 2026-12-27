import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/r2-capacity-preflight.py"


def module():
    if not SCRIPT.exists():
        raise AssertionError("repository-wide capacity preflight is missing")
    spec = importlib.util.spec_from_file_location("capacity", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class CapacityTests(unittest.TestCase):
    def setUp(self):
        self.m = module()
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        subprocess.run(["git", "init", "-q", self.root], check=True)
        for name, payload in [("bilder/kort/a.png", b"abc"), ("bilder/merker/b.webp", b"123456"), ("bilder/places/c.jpg", b"abcdefghi")]:
            p = self.root / name
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(payload)
        subprocess.run(["git", "-C", str(self.root), "add", "bilder"], check=True)
        self.rows = self.m.inventory(self.root)
        self.by_path = {r["path"]: r for r in self.rows}

    def evidence(self, path):
        row = self.by_path[path]
        return {k: row[k] for k in ("path", "bytes", "sha256", "git_blob")} | {
            "key": f"media/v1/{row['sha256']}/{Path(path).name}"
        }

    def test_inventory_uses_exact_tracked_bytes(self):
        self.assertEqual([r["path"] for r in self.rows], sorted(self.by_path))
        self.assertEqual(sum(r["bytes"] for r in self.rows), 18)
        self.assertEqual(len(self.rows), 3)
        (self.root / "bilder/extra.png").write_bytes(b"ignored")
        self.assertEqual(self.m.inventory(self.root), self.rows)
        (self.root / "bilder/kort/a.png").write_bytes(b"xyz")
        with self.assertRaisesRegex(ValueError, "Git blob mismatch"):
            self.m.inventory(self.root)

    def test_historic_and_approval_never_enable_exclusion(self):
        report = self.m.reconcile(self.rows, [self.evidence("bilder/kort/a.png")],
                                  [self.evidence("bilder/merker/b.webp")], 1_398_683_847)
        self.assertEqual(report["states"], {
            "historic_transfer": {"files": 1, "bytes": 3},
            "approved_upload_pending": {"files": 1, "bytes": 6},
            "rights_unreviewed": {"files": 1, "bytes": 9}})
        self.assertEqual(report["minimum_reduction_bytes"], 498_683_847)
        self.assertFalse(report["capacity_pass"])
        self.assertEqual(report["pages_exclusion_bytes"], 0)
        self.assertTrue(all(not r["approved_for_pages_exclusion"] for r in report["rows"]))
        self.assertEqual(report["review_queue"][0]["path"], "bilder/places/c.jpg")

    def test_ambiguous_or_changed_evidence_rejected(self):
        old = self.evidence("bilder/kort/a.png")
        for transfer, approved in (([old, old], []), ([old], [old]), ([old | {"sha256": "0" * 64}], []),
                                   ([], [old | {"git_blob": "0" * 40}]), ([], [old | {"key": "unsafe"}]),
                                   ([], [old | {"approved_for_pages_exclusion": True}]),
                                   ([], [old | {"path": "bilder/../secret.png"}])):
            with self.subTest(transfer=transfer, approved=approved):
                with self.assertRaises(ValueError):
                    self.m.reconcile(self.rows, transfer, approved, 900_000_000)

    def test_capacity_boundary(self):
        self.assertTrue(self.m.reconcile(self.rows, [], [], 900_000_000)["capacity_pass"])
        self.assertFalse(self.m.reconcile(self.rows, [], [], 900_000_001)["capacity_pass"])
        self.assertIsNone(self.m.reconcile(self.rows, [], [], None)["capacity_pass"])
        with self.assertRaises(ValueError):
            self.m.reconcile(self.rows, [], [], -1)

    def test_symlink_rejected(self):
        p = self.root / "bilder/kort/a.png"
        p.unlink()
        p.symlink_to(self.root / "bilder/merker/b.webp")
        with self.assertRaisesRegex(ValueError, "Unsafe"):
            self.m.inventory(self.root)


if __name__ == "__main__":
    unittest.main()
