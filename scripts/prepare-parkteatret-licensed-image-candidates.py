"""Stage only three reviewed public-source images; never bind to runtime."""
import hashlib
import io
import json
from pathlib import Path
from urllib.request import Request, urlopen
from PIL import Image, ImageOps

ROOT = Path("bilder/kort/candidates/parkteatret-licensed")
ROOT.mkdir(parents=True, exist_ok=True)
SOURCES = [
    {
        "id": "cliff_a_moustache",
        "url": "https://upload.wikimedia.org/wikipedia/commons/1/13/Portrett_av_Cliff_A._Moustache_-_ca._1990_-_kunstnerisk_leder_av_Nordic_Black_Theatre_-_Oslo_byarkiv_-_A-10419Ua0079001_%28cropped%29.jpg",
        "sourcePage": "https://commons.wikimedia.org/wiki/File:Portrett_av_Cliff_A._Moustache_-_ca._1990_-_kunstnerisk_leder_av_Nordic_Black_Theatre_-_Oslo_byarkiv_-_A-10419Ua0079001_(cropped).jpg",
        "credit": "Unknown photographer / Oslo byarkiv / Nordic Black Theatre A-10419/Ua/0079/001; crop Anne-Sophie Ofrim",
        "license": "CC BY-SA 3.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/",
        "dimensions": [738, 724], "sha1": "b17d1d399c5859e0dfbb21fab055c4ce6f39bb82", "role": "person_portrait_candidate"
    },
    {
        "id": "jarl_solberg",
        "url": "https://sceneweb.no/media2/56136/original",
        "sourcePage": "https://sceneweb.no/nb/multimedia/56136",
        "credit": "Unknown photographer / Nordic Black Theatre archive / Sceneweb, object 56136",
        "license": "CC BY-SA 3.0 NO", "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/no/",
        "dimensions": [1149, 1328], "role": "person_portrait_candidate"
    },
    {
        "id": "parkteatret_facade_2020",
        "url": "https://upload.wikimedia.org/wikipedia/commons/f/f7/Parkteatret_Olaf_Ryes_plass_11_Gr%C3%BCnerl%C3%B8kka_Oslo.jpg",
        "sourcePage": "https://commons.wikimedia.org/wiki/File:Parkteatret_Olaf_Ryes_plass_11_Gr%C3%BCnerl%C3%B8kka_Oslo.jpg",
        "credit": "Helge Høifødt / Wikimedia Commons", "license": "CC BY-SA 4.0",
        "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
        "dimensions": [5568, 3712], "role": "landscape_candidate_not_frontImage"
    },
]
rows = []
for src in SOURCES:
    row = dict(src)
    try:
        req = Request(src["url"], headers={"User-Agent": "HistoryGoImageIntake/1.0 (https://github.com/Paradispartiet/History-Go)"})
        with urlopen(req, timeout=35) as response:
            raw = response.read(16 * 1024 * 1024 + 1)
            if len(raw) > 16 * 1024 * 1024:
                raise ValueError("Source exceeds 16 MiB limit")
        sha1 = hashlib.sha1(raw).hexdigest()
        if src.get("sha1") and sha1 != src["sha1"]:
            raise ValueError("Original SHA-1 differs from reviewed source")
        with Image.open(io.BytesIO(raw)) as original:
            original.load()
            if list(original.size) != src["dimensions"]:
                raise ValueError(f"Unexpected original dimensions {original.size}")
            im = ImageOps.exif_transpose(original).convert("RGB")
        im.thumbnail((1400, 1400), Image.Resampling.LANCZOS)
        buffer = io.BytesIO()
        im.save(buffer, format="WEBP", quality=90, method=6)
        out = buffer.getvalue()
        target = ROOT / (src["id"] + ".webp")
        if target.exists() and target.read_bytes() != out:
            raise ValueError("Existing candidate differs; no overwrite")
        target.write_bytes(out)
        row.update(status="candidate_downloaded_not_approved", path=str(target), originalSha1=sha1,
                   originalSha256=hashlib.sha256(raw).hexdigest(), sha256=hashlib.sha256(out).hexdigest(),
                   outputDimensions=list(im.size), transformation="EXIF orientation, RGB, proportional downscale only, WebP quality 90; no crop",
                   runtimeRegistered=False, visualApproved=False)
    except Exception as error:
        row.update(status="download_or_validation_failed", error=str(error), runtimeRegistered=False, visualApproved=False)
    rows.append(row)
    print(src["id"], row["status"], row.get("error", ""))
manifest = {"schema":"history_go_parkteatret_licensed_image_candidates_v1", "status":"STAGING_ONLY",
            "candidateCount":sum(r["status"]=="candidate_downloaded_not_approved" for r in rows),
            "frontImageApproved":False, "runtimeRegistered":False, "rows":rows}
(ROOT / "provenance.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
