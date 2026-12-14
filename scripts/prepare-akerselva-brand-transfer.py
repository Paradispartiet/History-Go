"""Prepare byte-transfer candidates from visually reviewed exact official originals.

Only public brand image bytes are emitted to the existing read-only CI log.
No write to checkout, registry or active media path.
"""
import base64
import hashlib
import json
import os
from pathlib import Path
import struct
import subprocess

EXPECTED = {
    "oslo_badstuforening.pdf": "109a740fa439ec779724dd3e507dd8f098a9e17db0c9e042fdb6f5605dbca6ab",
    "bjoelsen_skoles_musikkorps.jpg": "9c0f838e39e2ef2baca51d8c18e189655254e63f3aff77e12ae562c4f59b20e2",
}

def main():
    if os.environ.get("GITHUB_ACTIONS") != "true" or os.environ.get("AKERSELVA_MEDIA_PREVIEW") != "1":
        raise SystemExit("disposable CI only")
    out = Path(os.environ["RUNNER_TEMP"]).resolve() / "akerselva-brand-source-preview"
    root = Path(__file__).resolve().parents[1]
    if out == root or root in out.parents:
        raise SystemExit("outside checkout required")
    for name, expected in EXPECTED.items():
        if hashlib.sha256((out / name).read_bytes()).hexdigest() != expected:
            raise ValueError("reviewed original changed: " + name)
    # The first-page PDF contains a single 529x95 embedded logo image, visually
    # reviewed separately against the rendered page. No page crop or redraw.
    prefix = out / "oslo_badstuforening_logo"
    subprocess.run(["pdfimages", "-f", "1", "-l", "1", "-png",
                    str(out / "oslo_badstuforening.pdf"), str(prefix)],
                   check=True, timeout=30)
    extracted = sorted(out.glob("oslo_badstuforening_logo-*.png"))
    if len(extracted) != 1:
        raise ValueError("unexpected embedded image count")
    png = extracted[0].read_bytes()
    if png[:8] != b"\x89PNG\r\n\x1a\n" or struct.unpack(">II", png[16:24]) != (529, 95):
        raise ValueError("unexpected logo dimensions")
    candidates = {
        "oslo_badstuforening.png": png,
        "bjoelsen_skoles_musikkorps.jpg": (out / "bjoelsen_skoles_musikkorps.jpg").read_bytes(),
    }
    review = []
    for name, data in candidates.items():
        digest = hashlib.sha256(data).hexdigest()
        encoded = base64.b64encode(data).decode("ascii")
        chunks = [encoded[i:i+2000] for i in range(0, len(encoded), 2000)]
        for i, chunk in enumerate(chunks):
            print(f"BRAND_BYTES {name} {i+1}/{len(chunks)} {chunk}")
        review.append({"name": name, "sha256": digest, "bytes": len(data),
                       "chunks": len(chunks), "status": "transfer_candidate_not_activated"})
    (out / "transfer-review.json").write_text(json.dumps(review, indent=2) + "\n")
    print("BRAND_TRANSFER_REPORT " + json.dumps(review))

if __name__ == "__main__":
    main()
