"""Prepare independently sourced Fossveien photographs; no runtime writes."""
from pathlib import Path
from PIL import Image, ImageOps
import argparse, hashlib, json, subprocess, tempfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "bilder/places"
REPORT = ROOT / "reports/place-production/fossveien-photo-review-20261205.json"
LICENSE = "https://creativecommons.org/publicdomain/zero/1.0/"
SOURCES = {
    "south": {
        "title": "Akerselva from Anne Holsens bru Oslo 2022-08-17 02.jpg",
        "page": "https://commons.wikimedia.org/w/index.php?title=File:Akerselva_from_Anne_Holsens_bru_Oslo_2022-08-17_02.jpg&oldid=1036050311",
        "url": "https://upload.wikimedia.org/wikipedia/commons/e/e4/Akerselva_from_Anne_Holsens_bru_Oslo_2022-08-17_02.jpg",
        "sha1": "64119f22a90baeb555c7ca29df09a3fe54d95d8a",
        "bytes": 37801592,
        "scope": "Sørover fra Anne Holsens bru: elveløp, grusbank, trær og industriarkitektur."
    },
    "north": {
        "title": "Akerselva from Anne Holsens bru Oslo 2022-08-17 01.jpg",
        "page": "https://commons.wikimedia.org/w/index.php?title=File:Akerselva_from_Anne_Holsens_bru_Oslo_2022-08-17_01.jpg&oldid=1036050305",
        "url": "https://upload.wikimedia.org/wikipedia/commons/2/22/Akerselva_from_Anne_Holsens_bru_Oslo_2022-08-17_01.jpg",
        "sha1": "4ca4dc48c03a311e8f3d91a315062ad4ef881f16",
        "bytes": 36382581,
        "scope": "Nordover fra Anne Holsens bru: elveløpet, vegetasjon og kornsiloen ved Nedre Foss."
    }
}
VARIANTS = [
    ("image", "south", "fossveien_elvestrekning_hero_20261205.webp", (1400,900), (0.50,0.57)),
    ("frontImage", "north", "fossveien_elvestrekning_front_20261205.webp", (900,1350), (0.42,0.50)),
    ("cardImage", "south", "fossveien_elvestrekning_card_20261205.webp", (900,600), (0.50,0.55))
]

def digest(path, algorithm):
    with path.open("rb") as f:
        return hashlib.file_digest(f, algorithm).hexdigest()

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--preview-dir", type=Path, required=True)
    args = p.parse_args()
    args.preview_dir.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    # Refuse to replace any existing asset.
    for _,_,name,_,_ in VARIANTS:
        assert not (OUT/name).exists(), f"Existing asset: {name}"
    assert not REPORT.exists(), f"Existing report: {REPORT}"
    metadata = {}
    with tempfile.TemporaryDirectory() as tmp:
        for key, src in SOURCES.items():
            original = Path(tmp)/f"{key}.jpg"
            subprocess.run(["curl","--fail","--location","--retry","3","--max-time","180",
                            "--user-agent","HistoryGo photo provenance verification (Wikimedia Commons CC0)",
                            "--output",str(original),src["url"]],check=True)
            assert original.stat().st_size == src["bytes"], "Original byte size mismatch"
            assert digest(original,"sha1") == src["sha1"], "Original SHA-1 mismatch"
            with Image.open(original) as im:
                assert im.format == "JPEG" and im.size == (8384,5612), "Original image metadata mismatch"
                im = ImageOps.exif_transpose(im).convert("RGB")
                assert im.size == (8384,5612), "Unexpected orientation"
                for field,source,name,size,center in VARIANTS:
                    if source != key:
                        continue
                    result = ImageOps.fit(im,size,method=Image.Resampling.LANCZOS,centering=center)
                    result.save(OUT/name,"WEBP",quality=86,method=6)
                    with Image.open(OUT/name) as check:
                        assert check.format == "WEBP" and check.size == size
                        check.verify()
                    result.thumbnail((700,700))
                    result.save(args.preview_dir/(name+".jpg"),quality=88)
                    metadata[field] = {
                        "path": str((OUT/name).relative_to(ROOT)),
                        "source": "wikimedia_commons",
                        "sourcePage": src["page"], "originalUrl":src["url"], "fileTitle":src["title"],
                        "author":"Leonhard Lenz", "credit":"Leonhard Lenz / Wikimedia Commons",
                        "licenseShortName":"CC0 1.0", "licenseUrl":LICENSE, "photoDate":"2022-08-17",
                        "originalWidth":8384,"originalHeight":5612,
                        "outputWidth":size[0],"outputHeight":size[1],
                        "sourceSha1":src["sha1"],"sourceSha256":digest(original,"sha256"),
                        "outputSha256":digest(OUT/name,"sha256"),"scopeNote":src["scope"],
                        "orientation":"portrait" if size[1]>size[0] else "landscape",
                        "transformation":"Beskåret, nedskalert og konvertert til WebP.",
                        "cropCentering":list(center)
                    }
        assert metadata["image"]["sourceSha256"] != metadata["frontImage"]["sourceSha256"]
        assert len(metadata)==3
    report = {
        "placeId":"fossveien_elvestrekning",
        "status":"assets_prepared_pending_visual_review_and_runtime_integration",
        "sourceReviewDate":"2026-12-05",
        "sourceLocationEvidence":"https://oslobyleksikon.no/side/Anne_Holsens_bro",
        "assets":metadata,
        "notDone":["visual review of generated derivatives","runtime binding","browser QA","V1 approval"]
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False,indent=2))
if __name__ == "__main__":
    main()
