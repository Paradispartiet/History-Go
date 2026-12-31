import importlib.util
from pathlib import Path
import tarfile
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/pages-built-capacity-report.py"


def module():
    if not SCRIPT.exists():
        raise AssertionError("actual built Pages archive measurement is missing")
    spec = importlib.util.spec_from_file_location("capacity", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class PagesBuiltCapacityTests(unittest.TestCase):
    def setUp(self):
        self.m = module()
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.archive = self.root / "artifact.tar"

    def create_archive(self, extras=()):
        import io
        with tarfile.open(self.archive, "w") as tar:
            for path, body in [("./index.html", b"hello"), ("./bilder/kort/a.png", b"a" * 100),
                               ("./bilder/merker/b.png", b"b" * 200), ("./reports/report.html", b"42")]:
                entry = tarfile.TarInfo(path)
                entry.size = len(body)
                tar.addfile(entry, io.BytesIO(body))
            for entry in extras:
                tar.addfile(entry)

    def test_real_archive_and_zip_measurement(self):
        self.create_archive()
        report = self.m.measure(self.archive)
        self.assertEqual(report["regular_files"], 4)
        self.assertEqual(report["site_payload_bytes"], 307)
        self.assertEqual(report["tar_bytes"], self.archive.stat().st_size)
        self.assertGreater(report["equivalent_zip_bytes"], 0)
        self.assertLess(report["equivalent_zip_bytes"], report["tar_bytes"])
        self.assertEqual(report["groups"]["bilder/kort"], {"files": 1, "bytes": 100})
        self.assertEqual(report["groups"]["bilder/merker"], {"files": 1, "bytes": 200})
        self.assertEqual(report["groups"]["reports"], {"files": 1, "bytes": 2})
        self.assertEqual(report["largest_files"][0]["path"], "bilder/merker/b.png")
        self.assertTrue(report["under_target"])
        self.assertFalse(report["release_authorized"])
        self.assertFalse(report["service_upload_measured"])

    def test_excludes_or_rejects_unexpected_archive_members(self):
        for name, kind in [("./bilder/kort/a.png", tarfile.REGTYPE),
                           ("../unsafe", tarfile.REGTYPE),
                           ("/etc/passwd", tarfile.REGTYPE),
                           ("./.github/private", tarfile.REGTYPE),
                           ("./symlink", tarfile.SYMTYPE),
                           ("./hardlink", tarfile.LNKTYPE)]:
            with self.subTest(name=name, kind=kind):
                entry = tarfile.TarInfo(name)
                entry.type = kind
                entry.linkname = "index.html"
                self.create_archive([entry])
                with self.assertRaises(ValueError):
                    self.m.measure(self.archive)

    def test_empty_archive_rejected(self):
        with tarfile.open(self.archive, "w"):
            pass
        with self.assertRaisesRegex(ValueError, "empty"):
            self.m.measure(self.archive)


if __name__ == "__main__":
    unittest.main()
