"""Prepare the two source-reviewed fish references; never edit species data."""
import argparse
import hashlib
import io
import json
import subprocess
from pathlib import Path
from PIL import Image, ImageOps

SOURCE = Path("reports/place-production/fossveien-fish-image-sources-20261206.json")

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output-dir", required=True, type=Path)
    args = parser.parse_args()
    target = args.output_dir
    target.mkdir(parents=True, exist_ok=True)
    manifest = json.loads(SOURCE.read_text(encoding="utf-8"))
    provenance = []
    for row in manifest["assets"]:
        destination = target / Path(row["path"]).name
        if destination.exists():
            raise RuntimeError(f"Refusing overwrite: {destination}")
        original = subprocess.check_output([
            "curl", "--fail", "--silent", "--show-error", "--location",
            "--proto", "=https", "--max-time", "90", "--max-filesize", "10000000",
            "--user-agent", "HistoryGoArchiveResearch/1.0 (fish reference provenance)",
            row["originalUrl"]
        ])
        if len(original) != row["bytes"] or hashlib.sha1(original).hexdigest() != row["sha1"]:
            raise RuntimeError(f"Original size/hash mismatch: {row['id']}")
        with Image.open(io.BytesIO(original)) as src:
            if src.format != "JPEG" or src.size != (row["width"], row["height"]):
                raise RuntimeError(f"Original decoded identity mismatch: {row['id']}")
            image = ImageOps.exif_transpose(src).convert("RGB")
            image.thumbnail((1500, 1000), Image.Resampling.LANCZOS)
            image.save(destination, "WEBP", quality=88, method=6)
        with Image.open(destination) as check:
            assert check.format == "WEBP"
            dims = list(check.size)
            check.verify()
        provenance.append({**row, "sourceSha256": hashlib.sha256(original).hexdigest(),
                           "outputSha256": hashlib.sha256(destination.read_bytes()).hexdigest(),
                           "outputDimensions": dims, "transformation": "Downscale only, WebP; no cropping",
                           "status": "binary_verified_visual_review_pending"})
    result = target / "fish-image-provenance.json"
    if result.exists():
        raise RuntimeError("Refusing provenance overwrite")
    result.write_text(json.dumps(provenance, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

if __name__ == "__main__":
    main()
