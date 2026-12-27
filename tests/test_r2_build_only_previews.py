import hashlib
import importlib.util
import tempfile
import unittest
from pathlib import Path
from PIL import Image

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/r2-build-only-previews.py"


def load():
    if not SCRIPT.exists():
        raise AssertionError("build-only R2 candidate packer is missing")
    spec = importlib.util.spec_from_file_location("previews", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class PreviewTests(unittest.TestCase):
    def setUp(self):
        self.m = load()
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        base = Path(self.tmp.name)
        self.root, self.site = base / "repo", base / "r2-preview-site"
        self.root.mkdir()
        self.site.mkdir()
        self.path = "bilder/merker/archive/test.png"
        self.source = self.root / self.path
        self.dest = self.site / self.path
        self.source.parent.mkdir(parents=True)
        self.dest.parent.mkdir(parents=True)
        im = Image.new("RGBA", (1200, 800), (0, 0, 0, 0))
        im.paste((255, 255, 0, 255), (150, 150, 1050, 650))
        im.save(self.source, compress_level=0)
        self.original = self.source.read_bytes()
        self.dest.write_bytes(self.original)
        self.row = {"path": self.path, "group": "badge_archive", "bytes": len(self.original),
                    "sha256": hashlib.sha256(self.original).hexdigest(),
                    "git_blob": hashlib.sha1(f"blob {len(self.original)}\0".encode()+self.original).hexdigest(),
                    "active_canonical_refs": 0, "direct_runtime_refs": 0,
                    "approved_for_upload": False, "approved_for_pages_exclusion": False}
        self.doc = {"schema": "history-go-r2-build-preview-only-v1", "preview_only": True,
                    "release_authorized": False, "count": 1, "rows": [self.row]}

    def test_generated_site_only_and_original_format(self):
        report = self.m.apply_preview(self.root, self.site, self.doc)
        self.assertEqual(self.source.read_bytes(), self.original)
        self.assertLess(self.dest.stat().st_size, len(self.original))
        with Image.open(self.dest) as im:
            self.assertEqual(im.format, "PNG")
            self.assertEqual(im.size, (512, 341))
            self.assertEqual(im.getchannel("A").getextrema(), (0, 255))
        self.assertFalse(report["release_authorized"])
        self.assertGreater(report["raw_source_reduction"], 0)

    def test_badge_tighter_fallback_has_exact_metadata_and_pixels(self):
        import io
        from PIL import ImageOps, PngImagePlugin
        image = Image.new("RGBA", (1254, 1254), (12, 34, 56, 144))
        tags = PngImagePlugin.PngInfo()
        tags.add_itxt("Author", "Original test author")
        stream = io.BytesIO()
        image.save(stream, format="PNG", compress_level=0, pnginfo=tags, dpi=(96,96))
        raw = stream.getvalue()
        candidate, detail = self.m.encode_preview(raw, "badge_archive", ".png")
        self.assertEqual(detail["fallback_dimensions"], [512,512])
        self.assertLess(len(candidate), detail["previous_badge_fallback_bytes"])
        self.assertEqual(detail["selected_badge_edge"], 512)
        with Image.open(io.BytesIO(raw)) as original, Image.open(io.BytesIO(candidate)) as decoded:
            self.assertEqual(decoded.text, original.text)
            self.assertEqual(decoded.info.get("dpi"), original.info.get("dpi"))
            self.assertEqual(decoded.tobytes(), ImageOps.contain(original, (512,512), Image.Resampling.LANCZOS).tobytes())

    def test_badge_fine_detail_uses_640_or_retains_prior_768(self):
        import io
        from PIL import ImageDraw
        for period, expected in ((11,768),(13,640)):
            image = Image.new("RGBA", (1254,1254), "white")
            draw = ImageDraw.Draw(image)
            for x in range(0,1254,period):
                draw.rectangle((x,0,x+period//2,1253),fill="black")
            stream=io.BytesIO();image.save(stream,format="PNG",compress_level=0)
            raw=stream.getvalue()
            candidate,detail=self.m.encode_preview(raw,"badge_archive",".png")
            previous,old=self.m._encode_preview_at_edge(raw,"badge_archive",".png")
            self.assertEqual(detail["fallback_dimensions"],[expected,expected])
            self.assertEqual(detail["previous_badge_fallback_sha256"],hashlib.sha256(previous).hexdigest())
            self.assertLessEqual(max(detail["display_mae"]),3.0)
            if expected==768:
                self.assertEqual(previous,candidate)
                self.assertIsNone(detail["selected_badge_edge"])
            else:
                self.assertEqual(detail["selected_badge_edge"],640)
                self.assertLess(len(candidate),len(previous))

    def test_portrait_full_frame_jpeg_fallback(self):
        path = "bilder/kort/people/example.jpg"
        source, dest = self.root / path, self.site / path
        source.parent.mkdir(parents=True)
        dest.parent.mkdir(parents=True)
        Image.new("RGB", (2400, 1200), (50, 80, 110)).save(source, quality=97)
        raw = source.read_bytes()
        dest.write_bytes(raw)
        row = {"path": path, "group": "portrait", "bytes": len(raw),
               "sha256": hashlib.sha256(raw).hexdigest(),
               "git_blob": hashlib.sha1(f"blob {len(raw)}\0".encode()+raw).hexdigest(),
               "approved_for_upload": False, "approved_for_pages_exclusion": False}
        report = self.m.apply_preview(self.root, self.site, self.doc | {"rows": [row]})
        self.assertEqual(source.read_bytes(), raw)
        with Image.open(dest) as im:
            self.assertEqual(im.format, "JPEG")
            self.assertEqual(im.size, (1600, 800))
        self.assertGreater(report["raw_source_reduction"], 0)

    def test_nature_full_frame_webp_and_scope(self):
        path = "bilder/natur/fauna/godkjent/example.webp"
        source, dest = self.root / path, self.site / path
        source.parent.mkdir(parents=True)
        dest.parent.mkdir(parents=True)
        im = Image.effect_noise((1536, 1024), 14).convert("RGBA")
        im.putalpha(Image.new("L", im.size, 180))
        im.save(source, format="WEBP", lossless=True)
        raw = source.read_bytes()
        dest.write_bytes(raw)
        row = {"path": path, "group": "nature", "bytes": len(raw),
               "sha256": hashlib.sha256(raw).hexdigest(),
               "git_blob": hashlib.sha1(f"blob {len(raw)}\0".encode()+raw).hexdigest(),
               "exact_original_art_evidence": True,
               "approved_for_upload": False, "approved_for_pages_exclusion": False}
        for bad in [row | {"exact_original_art_evidence": False},
                    row | {"path": "bilder/kort/people/example.webp"}]:
            with self.assertRaises(ValueError):
                self.m.apply_preview(self.root, self.site, self.doc | {"rows": [bad]})
        report = self.m.apply_preview(self.root, self.site, self.doc | {"rows": [row]})
        self.assertEqual(source.read_bytes(), raw)
        with Image.open(dest) as im:
            self.assertEqual(im.format, "WEBP")
            self.assertEqual(im.size, (1024, 683))
            self.assertEqual(im.getchannel("A").getextrema(), (180, 180))
        self.assertFalse(report["release_authorized"])

    def test_same_format_png_display_and_metadata_hold(self):
        path = "bilder/kort/places/example.png"
        source, dest = self.root / path, self.site / path
        source.parent.mkdir(parents=True)
        dest.parent.mkdir(parents=True)
        im = Image.new("RGBA", (1536, 1024), (150, 120, 30, 145))
        im.save(source, compress_level=0)
        raw = source.read_bytes()
        dest.write_bytes(raw)
        row = {"path": path, "group": "png_display", "bytes": len(raw),
               "sha256": hashlib.sha256(raw).hexdigest(),
               "git_blob": hashlib.sha1(f"blob {len(raw)}\0".encode()+raw).hexdigest(),
               "same_format_candidate_only": True,
               "approved_for_upload": False, "approved_for_pages_exclusion": False}
        for bad in [row | {"same_format_candidate_only":False}, row | {"path":"bilder/logo_historygo.PNG"}]:
            with self.assertRaises(ValueError):
                self.m.apply_preview(self.root, self.site, self.doc | {"rows":[bad]})
        report=self.m.apply_preview(self.root,self.site,self.doc | {"rows":[row]})
        self.assertEqual(source.read_bytes(),raw)
        with Image.open(dest) as decoded:
            self.assertEqual(decoded.format,"PNG")
            self.assertEqual(decoded.size,(900,600))
            self.assertEqual(decoded.getchannel("A").getextrema(),(145,145))
        self.assertFalse(report["release_authorized"])

    def test_png_tighter_visual_hold_keeps_prior_1280_fallback(self):
        import io
        from PIL import ImageDraw
        image=Image.new("RGB",(1800,1200),"white")
        draw=ImageDraw.Draw(image)
        # A repeatable fine contrast pattern passes 1280 at the existing
        # 750px threshold, but fails the 900px candidate.
        for x in range(0,1800,22):
            draw.rectangle((x,0,x+10,1199),fill="black")
        stream=io.BytesIO();image.save(stream,format="PNG",compress_level=0)
        raw=stream.getvalue()
        fallback,detail=self.m.encode_preview(raw,"png_display",".png")
        self.assertEqual(detail["fallback_dimensions"],[1280,853])
        self.assertEqual(detail["previous_png_fallback_bytes"],len(fallback))
        self.assertEqual(detail["previous_png_fallback_sha256"],hashlib.sha256(fallback).hexdigest())
        self.assertLess(len(fallback),len(raw))
        self.assertLessEqual(max(detail["display_mae"]),2.0)

    def test_review_only_webp_full_frame_alpha(self):
        path = "bilder/places/example.webp"
        source, dest = self.root / path, self.site / path
        source.parent.mkdir(parents=True)
        dest.parent.mkdir(parents=True)
        im = Image.effect_noise((1536, 1024), 10).convert("RGBA")
        im.putalpha(Image.new("L", im.size, 143))
        im.save(source, format="WEBP", lossless=True)
        raw = source.read_bytes()
        dest.write_bytes(raw)
        row = {"path": path, "group": "webp_display", "bytes": len(raw),
               "sha256": hashlib.sha256(raw).hexdigest(),
               "git_blob": hashlib.sha1(f"blob {len(raw)}\0".encode()+raw).hexdigest(),
               "same_format_candidate_only": True,
               "approved_for_upload": False, "approved_for_pages_exclusion": False}
        report = self.m.apply_preview(self.root, self.site, self.doc | {"rows": [row]})
        self.assertEqual(source.read_bytes(), raw)
        with Image.open(dest) as im:
            self.assertEqual(im.format, "WEBP")
            self.assertEqual(im.size, (1024, 683))
            self.assertEqual(im.getchannel("A").getextrema(), (143, 143))
        self.assertFalse(report["release_authorized"])

    def test_review_only_jpeg_metadata_hold(self):
        import io
        im = Image.new("RGB", (1800, 1200), (40, 80, 140))
        stream = io.BytesIO()
        im.save(stream, format="JPEG", quality=99, dpi=(300, 300))
        raw = stream.getvalue()
        preview, detail = self.m.encode_preview(raw, "jpeg_display", ".jpeg")
        self.assertLess(len(preview), len(raw))
        with Image.open(io.BytesIO(preview)) as decoded:
            self.assertEqual(decoded.format, "JPEG")
            self.assertEqual(decoded.size, (1280, 853))
            self.assertEqual(decoded.info.get("dpi"), (300, 300))
        exif = Image.Exif()
        exif[274] = 6
        stream = io.BytesIO()
        im.save(stream, format="JPEG", exif=exif)
        with self.assertRaises(ValueError):
            self.m.encode_preview(stream.getvalue(), "jpeg_display", ".jpg")

    def test_medium_webp_display_is_candidate_only(self):
        path = "bilder/steder/example.webp"
        source, dest = self.root / path, self.site / path
        source.parent.mkdir(parents=True)
        dest.parent.mkdir(parents=True)
        im = Image.effect_noise((1200, 800), 8).convert("RGB")
        im.save(source, format="WEBP", lossless=True)
        raw = source.read_bytes()
        dest.write_bytes(raw)
        row = {"path": path, "group": "webp_medium", "bytes": len(raw),
               "sha256": hashlib.sha256(raw).hexdigest(),
               "git_blob": hashlib.sha1(f"blob {len(raw)}\0".encode()+raw).hexdigest(),
               "same_format_candidate_only": True,
               "approved_for_upload": False, "approved_for_pages_exclusion": False}
        for bad in [row | {"same_format_candidate_only":False}, row | {"path":"bilder/kart/test.webp"}]:
            with self.assertRaises(ValueError):
                self.m.apply_preview(self.root, self.site, self.doc | {"rows":[bad]})
        self.m.apply_preview(self.root,self.site,self.doc | {"rows":[row]})
        self.assertEqual(source.read_bytes(),raw)
        with Image.open(dest) as im:
            self.assertEqual(im.format,"WEBP")
            self.assertEqual(im.size,(900,600))

    def test_medium_png_keeps_same_format_and_alpha(self):
        path = "bilder/merker/example.PNG"
        source, dest = self.root / path, self.site / path
        source.parent.mkdir(parents=True,exist_ok=True)
        dest.parent.mkdir(parents=True,exist_ok=True)
        im = Image.new("RGBA", (1200, 800), (30,120,150,160))
        im.save(source, compress_level=0)
        raw = source.read_bytes()
        dest.write_bytes(raw)
        row = {"path": path, "group": "png_medium", "bytes": len(raw),
               "sha256": hashlib.sha256(raw).hexdigest(),
               "git_blob": hashlib.sha1(f"blob {len(raw)}\0".encode()+raw).hexdigest(),
               "same_format_candidate_only": True,
               "approved_for_upload": False, "approved_for_pages_exclusion": False}
        self.m.apply_preview(self.root,self.site,self.doc | {"rows":[row]})
        self.assertEqual(source.read_bytes(),raw)
        with Image.open(dest) as decoded:
            self.assertEqual(decoded.format,"PNG")
            self.assertEqual(decoded.size,(900,600))
            self.assertEqual(decoded.getchannel("A").getextrema(),(160,160))

    def test_map_preview_keeps_transparency_and_full_frame(self):
        path = "bilder/kart/steder/example.webp"
        source, dest = self.root / path, self.site / path
        source.parent.mkdir(parents=True)
        dest.parent.mkdir(parents=True)
        im = Image.effect_noise((512, 320), 8).convert("RGBA")
        im.putalpha(Image.new("L", im.size, 170))
        im.save(source,format="WEBP",lossless=True)
        raw = source.read_bytes()
        dest.write_bytes(raw)
        row = {"path": path, "group": "map_display", "bytes": len(raw),
               "sha256": hashlib.sha256(raw).hexdigest(),
               "git_blob": hashlib.sha1(f"blob {len(raw)}\0".encode()+raw).hexdigest(),
               "same_format_candidate_only": True,
               "approved_for_upload": False, "approved_for_pages_exclusion": False}
        self.m.apply_preview(self.root,self.site,self.doc | {"rows":[row]})
        self.assertEqual(source.read_bytes(),raw)
        with Image.open(dest) as decoded:
            self.assertEqual(decoded.format,"WEBP")
            self.assertEqual(decoded.size,(384,240))
            self.assertEqual(decoded.getchannel("A").getextrema(),(170,170))

    def test_changed_site_or_source_fails_before_write(self):
        self.dest.write_bytes(b"changed")
        with self.assertRaises(ValueError):
            self.m.apply_preview(self.root, self.site, self.doc)
        self.assertEqual(self.dest.read_bytes(), b"changed")
        self.dest.write_bytes(self.original)
        self.source.write_bytes(b"changed source")
        with self.assertRaises(ValueError):
            self.m.apply_preview(self.root, self.site, self.doc)
        self.assertEqual(self.dest.read_bytes(), self.original)

    def test_review_only_scope_and_path_fail_closed(self):
        for doc in [self.doc | {"release_authorized": True},
                    self.doc | {"preview_only": False},
                    self.doc | {"rows": [self.row | {"approved_for_upload": True}]},
                    self.doc | {"rows": [self.row | {"active_canonical_refs": 1}]},
                    self.doc | {"rows": [self.row | {"direct_runtime_refs": 1}]},
                    self.doc | {"rows": [self.row | {"path": "bilder/merker/../x.png"}]},
                    self.doc | {"rows": [self.row, self.row], "count": 2}]:
            with self.subTest(doc=doc):
                with self.assertRaises(ValueError):
                    self.m.apply_preview(self.root, self.site, doc)
                self.assertEqual(self.dest.read_bytes(), self.original)
        with self.assertRaises(ValueError):
            self.m.apply_preview(self.root, self.root, self.doc)

    def test_symlinked_destination_rejected(self):
        self.dest.unlink()
        self.dest.symlink_to(self.source)
        with self.assertRaises(ValueError):
            self.m.apply_preview(self.root, self.site, self.doc)
        self.assertEqual(self.source.read_bytes(), self.original)


if __name__ == "__main__":
    unittest.main()
