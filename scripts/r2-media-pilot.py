"""Create a byte-verified, content-addressed R2 mirror of explicitly selected active badge groups.
Default is a local inventory only. Never edits source files or app URLs.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import subprocess
from urllib.parse import quote, urlsplit
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
SCOPES = {
    "musikk": ("bilder/merker/musikk-brodert-v1.webp", 10),
    "kunst": ("bilder/merker/kunst-brodert.webp", 11),
    "religion": ("bilder/merker/religion-godkjent.webp", 9),
    "scenekunst": ("bilder/merker/scenekunst-brodert-v1.webp", 8),
    "vitenskap": ("bilder/merker/vitenskap/brodert/vitenskap.webp", 17),
    "litteratur": ("bilder/merker/litteratur-brodert-v4.webp", 9),
    "film_tv": ("bilder/merker/film_tv-brodert-v5.webp", 13),
    "by": ("bilder/merker/by-brodert-v6.webp", 11),
    "historie": ("bilder/merker/historie.PNG", 15),
    "filosofi": ("bilder/merker/filosofi-brodert-v1.webp", 1),
    "natur": ("bilder/merker/natur-brodert-v4.webp", 1),
    "sport": ("bilder/merker/sport.PNG", 1),
    "politikk": ("bilder/merker/politikk.PNG", 1),
    "naeringsliv": ("bilder/merker/naeringsliv3.webp", 1),
    "subkultur": ("bilder/merker/Subkultur3.PNG", 1),
    "media": ("bilder/merker/media-brodert-lysbla.webp", 1),
    "psykologi": ("bilder/merker/psykologi-brodert-v1.webp", 1),
    "helse": ("bilder/merker/helse-brodert-v1.webp", 1),
    "utdanning": ("bilder/merker/utdanning-brodert-v1.webp", 1),
}

BATCH15_SCOPE = "godkjente-15-20261217"
BATCH15_APPROVAL = "docs/R2_BATCH15_PUBLIC_DISTRIBUTION_APPROVAL_20261217.json"
BATCH15_IDS = {
    "vitenskap": {"teknologi_og_ingeniorfag", "data_programvare_og_algoritmer", "nettverk_og_digital_infrastruktur"},
    "kunst": {"kunstinstitusjoner", "offentlig_kunst"},
    "by": {"klassisk_arkitektur", "modernisme", "funksjonalisme", "brutalisme"},
    "film_tv": {"spillefilm", "kortfilm", "dokumentarfilm", "tv_serier", "nyheter_og_reportasje", "klassikere"},
}
BATCH15_STATEMENT = "Jeg bekrefter distribusjonsrettighetene og godkjenner offentlig R2-distribusjon av følgende 15 merkebilder, med originalene bevart i GitHub: Teknologi og ingeniørfag; Data, programvare og algoritmer; Nettverk og digital infrastruktur; Kunstinstitusjoner; Offentlig kunst; Klassisk arkitektur; Modernisme; Funksjonalisme; Brutalisme; Spillefilm; Kortfilm; Dokumentarfilm; TV-serier; Nyheter og reportasje; Klassikere."

# Read-only inventory of active place image pairs, never an upload approval.
PLACE_PILOT = {
    "blaa": ("bilder/places/candidates/oslo-v1-20261018/blaa_hero.webp",
             "bilder/places/candidates/oslo-v1-20261018/blaa_portrait.webp"),
    "john_dee": ("bilder/places/john_dee.webp", "bilder/places/john_dee_front_portrait.webp"),
    "rockefeller": ("bilder/places/candidates/oslo-v1-20261018/rockefeller_hero.webp",
                    "bilder/places/candidates/oslo-v1-20261018/rockefeller_portrait.webp"),
    "salt": ("bilder/places/salt.webp", "bilder/places/salt_front_portrait.webp"),
}

def place_inventory(root):
    rows = []
    for place_id, expected in PLACE_PILOT.items():
        place = json.loads((root / f"data/places/musikk/oslo/places_musikk/{place_id}.json").read_text(encoding="utf-8"))
        if (place.get("id") != place_id or place.get("category") != "musikk"
                or (place.get("image"), place.get("frontImage")) != expected):
            raise ValueError(f"Unexpected active place image pair: {place_id}")
        for field, name in zip(("image", "frontImage"), expected):
            meta = place.get(field + "Meta") or {}
            if (meta.get("license") != "CC BY-SA 4.0"
                    or not meta.get("creator") or not meta.get("credit")
                    or not meta.get("transformation")
                    or not str(meta.get("sourcePage", "")).startswith("https://commons.wikimedia.org/wiki/File:")):
                raise ValueError(f"Missing existing attribution: {place_id}/{field}")
            p = PurePosixPath(name)
            file = root / name
            if (p.is_absolute() or ".." in p.parts or p.suffix != ".webp"
                    or not file.is_file() or file.is_symlink()
                    or not file.resolve().is_relative_to(root.resolve())):
                raise ValueError(f"Invalid source: {name}")
            raw = file.read_bytes()
            if raw[:4] != b"RIFF" or raw[8:12] != b"WEBP":
                raise ValueError(f"Invalid WebP header: {name}")
            digest = hashlib.sha256(raw).hexdigest()
            rows.append({"path": name, "bytes": len(raw), "sha256": digest,
                         "key": f"media/v1/{digest}/{p.name}", "content_type": "image/webp",
                         "place_id": place_id, "field": field,
                         "attribution": {"creator": meta["creator"], "credit": meta["credit"],
                                         "source_page": meta["sourcePage"], "license": meta["license"],
                                         "license_url": meta.get("licenseUrl") or "https://creativecommons.org/licenses/by-sa/4.0/",
                                         "transformation": meta["transformation"]}})
    if len(rows) != 8 or len({row["path"] for row in rows}) != 8:
        raise ValueError("Unexpected place pilot inventory")
    return rows

def inventory(root, category="musikk"):
    if category == BATCH15_SCOPE:
        return batch15_inventory(root)
    if category == "musikk-steder":
        return place_inventory(root)
    if category == "kunst-originalillustrasjoner":
        rows = inventory(root, "kunst")
        review = json.loads((root / "docs/R2_KUNST_SUBSET_REVIEW_20261215.json").read_text(encoding="utf-8"))
        expected = {"design_og_form", "fotokunst", "kunsthistorie", "samtidskunst", "street_art"}
        if (review["schema"] != "history-go-r2-kunst-subset-review-v1"
                or review["mode"] != "inventory_only"
                or review["approved_for_upload"] is not False
                or review["approved_for_pages_exclusion"] is not False
                or len(review["files"]) != 11
                or any(x["approved_for_upload"] is not False for x in review["files"])):
            raise ValueError("Invalid read-only Kunst review")
        evidence = {x["path"]: x for x in review["files"]}
        if len(evidence) != 11 or set(evidence) != {x["path"] for x in rows}:
            raise ValueError("Kunst review does not cover all active paths")
        mapping = json.loads((root / "data/badges/kunst.json").read_text(encoding="utf-8"))["subBadgeImages"]
        selected = []
        for row in rows:
            prior = evidence[row["path"]]
            if row["sha256"] != prior["sha256"] or row["bytes"] != prior["bytes"]:
                raise ValueError("Kunst review bytes changed")
            if prior["group"] == "documented_generated_origin":
                if mapping.get(prior["id"]) != row["path"] or not prior["origin_evidence"]:
                    raise ValueError("Kunst review active mapping or origin changed")
                selected.append(row)
            elif prior["group"] != "hold_for_provenance":
                raise ValueError("Unknown Kunst review group")
        if ({evidence[x["path"]]["id"] for x in selected} != expected
                or len(selected) != 5 or review["selected_count"] != 5
                or review["held_count"] != 6
                or sum(x["bytes"] for x in selected) != review["selected_bytes"]):
            raise ValueError("Unexpected Kunst subset scope")
        return selected
    if category == "litteratur-undermerker":
        rows = inventory(root, "litteratur")
        artwork = json.loads((root / "data/badges/litteratur_eight_visual_candidates_20261124.json").read_text(encoding="utf-8"))
        approval = artwork["visualApproval"]
        candidates = artwork["candidates"]
        if (approval["date"] != "2026-11-25" or set(approval["scope"]) != {a["id"] for a in candidates}
                or len(approval["scope"]) != 8):
            raise ValueError("Missing exact documented literature approval")
        approved_paths = {a["webp"]["path"] for a in candidates}
        selected = [row for row in rows if row["path"] in approved_paths]
        if len(selected) != 8 or {row["path"] for row in selected} != approved_paths:
            raise ValueError("Unexpected approved literature transfer scope")
        return selected
    if category not in SCOPES:
        raise ValueError("Unsupported badge group")
    main_image, expected_count = SCOPES[category]
    data = json.loads((root / f"data/badges/{category}.json").read_text(encoding="utf-8"))
    sub_images = data.get("subBadgeImages", {})
    if not isinstance(sub_images, dict):
        raise ValueError("Invalid subbadge image mapping")
    images = [data["image"], *sub_images.values()]
    expected_hashes = None
    if category == "religion":
        artwork = json.loads((root / "data/badges/religion_underbadge_artwork.json").read_text(encoding="utf-8"))
        assets = artwork["assets"]
        if (artwork["categoryId"] != category or artwork["parentImage"] != main_image
                or len(assets) != 8 or {a["id"]: a["image"] for a in assets} != data["subBadgeImages"]
                or not set(data["subBadgeImages"]).issubset(data["sub"])):
            raise ValueError("Religion artwork register does not match active paths")
        expected_hashes = {main_image: artwork["parentImageSha256"], **{a["image"]: a["sha256"] for a in assets}}
        if len(expected_hashes) != expected_count:
            raise ValueError("Duplicate religion artwork paths")
    if category == "scenekunst":
        artwork = json.loads((root / "data/badges/underbadge_batch01_production.json").read_text(encoding="utf-8"))["families"][category]
        parents = json.loads((root / "data/badges/embroidered_rollout_v2.json").read_text(encoding="utf-8"))["assets"]
        parent, = [a for a in parents if a["id"] == category]
        assets = artwork["assets"]
        if (artwork["categoryId"] != category or artwork["parentImage"] != main_image
                or parent["image"] != main_image or len(assets) != 7
                or {a["id"]: a["selectedImage"] for a in assets} != data["subBadgeImages"]):
            raise ValueError("Scenekunst artwork register does not match active paths")
        expected_hashes = {main_image: parent["sha256"]}
        for asset in assets:
            candidate = asset["replacementCandidate"]
            if (candidate["selectedImage"] != asset["selectedImage"] or candidate["status"] != "active"
                    or candidate["visualApproved"] is not True or candidate["repositoryUploaded"] is not True):
                raise ValueError("Scenekunst replacement is not registered as active")
            expected_hashes[asset["selectedImage"]] = candidate["sha256"]
        if len(expected_hashes) != expected_count:
            raise ValueError("Duplicate Scenekunst artwork paths")
    if category == "vitenskap":
        artwork = json.loads((root / "data/badges/vitenskap_underbadge_artwork.json").read_text(encoding="utf-8"))
        assets = artwork["assets"]
        # The older artwork register covers only seven of sixteen active subbadges.
        # Check those paths without treating the partial register as a rights or hash approval.
        if (artwork["categoryId"] != category or artwork["parentImage"] != main_image
                or not assets or len({a["id"] for a in assets}) != len(assets)
                or any(data["subBadgeImages"].get(a["id"]) != a["image"]
                       or a["parentBadgeId"] != category for a in assets)):
            raise ValueError("Vitenskap artwork register does not match active paths")
    if category == "litteratur":
        artwork = json.loads((root / "data/badges/litteratur_eight_visual_candidates_20261124.json").read_text(encoding="utf-8"))
        parents = json.loads((root / "data/badges/embroidered_rollout_v1.json").read_text(encoding="utf-8"))["assets"]
        parent, = [a for a in parents if a["id"] == category]
        assets = artwork["candidates"]
        if (artwork["categoryId"] != category or parent["image"] != main_image
                or artwork["visualApprovalReceived"] is not True or artwork["assetsUploadedToGithub"] is not True
                or len(assets) != 8 or {a["id"]: a["webp"]["path"] for a in assets} != data["subBadgeImages"]):
            raise ValueError("Litteratur artwork register does not match approved active paths")
        expected_hashes = {main_image: parent["sha256"], **{a["webp"]["path"]: a["webp"]["sha256"] for a in assets}}
        if len(expected_hashes) != expected_count:
            raise ValueError("Duplicate Litteratur artwork paths")
    if category == "film_tv":
        artwork = json.loads((root / "data/badges/underbadge_batch01_production.json").read_text(encoding="utf-8"))["families"][category]
        parents = json.loads((root / "data/badges/embroidered_rollout_v1.json").read_text(encoding="utf-8"))["assets"]
        parent, = [a for a in parents if a["id"] == category]
        assets = artwork["assets"]
        if (artwork["categoryId"] != category or artwork["parentImage"] != main_image
                or parent["image"] != main_image or len(assets) != 12
                or {a["id"]: a["selectedImage"] for a in assets} != data["subBadgeImages"]):
            raise ValueError("Film & TV artwork register does not match active paths")
        expected_hashes = {main_image: parent["sha256"]}
        for asset in assets:
            candidate = asset.get("replacementCandidate")
            if candidate is not None:
                if (candidate["selectedImage"] != asset["selectedImage"] or candidate["status"] != "active"
                        or candidate["visualApproved"] is not True):
                    raise ValueError("Film & TV replacement is not registered as active")
                expected_hashes[asset["selectedImage"]] = candidate["sha256"]
            else:
                if asset["status"] != "integrated" or asset["quality"]["visualApproved"] is not True or asset["quality"]["technicalApproved"] is not True:
                    raise ValueError("Film & TV asset is not registered as integrated")
                expected_hashes[asset["selectedImage"]] = asset["sha256"]
        if len(expected_hashes) != expected_count:
            raise ValueError("Duplicate Film & TV artwork paths")
    if category == "by":
        artwork = json.loads((root / "data/badges/underbadge_batch01_production.json").read_text(encoding="utf-8"))["families"][category]
        parents = json.loads((root / "data/badges/embroidered_rollout_v1.json").read_text(encoding="utf-8"))["assets"]
        parent, = [a for a in parents if a["id"] == category]
        assets = artwork["assets"]
        if (artwork["categoryId"] != category or artwork["parentImage"] != main_image
                or parent["image"] != main_image or len(assets) != 10
                or {a["id"]: a["selectedImage"] for a in assets} != data["subBadgeImages"]):
            raise ValueError("By artwork register does not match active paths")
        expected_hashes = {main_image: parent["sha256"]}
        for asset in assets:
            if (asset["status"] != "integrated" or asset["quality"]["visualApproved"] is not True
                    or asset["quality"]["technicalApproved"] is not True):
                raise ValueError("By asset is not registered as integrated")
            # Use integrated top-level selection; replacement metadata can retain historical pending status.
            expected_hashes[asset["selectedImage"]] = asset["sha256"]
        if len(expected_hashes) != expected_count:
            raise ValueError("Duplicate By artwork paths")
    if (data["id"] != category or data["image"] != main_image
        or len(images) != expected_count or len(images) != len(set(images))
        or (expected_count == 1 and sub_images)
        or (expected_count > 1 and category != "religion" and set(data["sub"]) != set(sub_images))):
        raise ValueError("Unexpected badge image inventory")
    result = []
    subdir = "bilder/merker/religion/familie/godkjent" if category == "religion" else f"bilder/merker/{category}/undermerker"
    if category == "vitenskap":
        subdir = "bilder/merker/vitenskap/brodert"
    for name in sorted(images):
        p = PurePosixPath(name)
        png_parent = name == main_image and category in {"historie", "sport", "politikk", "subkultur"}
        if (p.is_absolute() or ".." in p.parts
            or (p.suffix != ".webp" and not (png_parent and p.suffix == ".PNG"))
            or not (name == main_image or str(p.parent) == subdir)):
            raise ValueError(f"Path outside pilot scope: {name}")
        file = root / name
        if not file.is_file() or file.is_symlink() or not file.resolve().is_relative_to(root.resolve()):
            raise ValueError(f"Invalid source: {name}")
        raw = file.read_bytes()
        if png_parent:
            if raw[:8] != b"\x89PNG\r\n\x1a\n" or raw[12:16] != b"IHDR":
                raise ValueError(f"Invalid PNG header: {name}")
            content_type = "image/png"
        else:
            if raw[:4] != b"RIFF" or raw[8:12] != b"WEBP":
                raise ValueError(f"Invalid WebP header: {name}")
            content_type = "image/webp"
        digest = hashlib.sha256(raw).hexdigest()
        if expected_hashes is not None and digest != expected_hashes[name]:
            raise ValueError(f"Artwork hash mismatch: {name}")
        result.append({"path": name, "bytes": len(raw), "sha256": digest,
                       "key": f"media/v1/{digest}/{p.name}", "content_type": content_type})
    return result

def validate_kunst_upload_approval(rows, approval):
    """Require the recorded authorization to match the exact inventoried bytes."""
    expected_ids = {"design_og_form", "fotokunst", "kunsthistorie", "samtidskunst", "street_art"}
    if (approval["schema"] != "history-go-r2-public-distribution-approval-v1"
            or approval["category"] != "kunst-originalillustrasjoner"
            or approval["approved_at"] != "2026-12-15"
            or approval["user_statement"] != "Jeg godkjenner offentlig R2-distribusjon av de fem KI-genererte Kunst-illustrasjonene, med originalene bevart i GitHub."
            or approval["approved_for_upload"] is not True
            or approval["preserve_github_originals"] is not True
            or approval["approved_for_pages_exclusion"] is not False
            or approval["production_enabled"] is not False
            or approval["physical_ipad_acceptance"] is not False):
        raise ValueError("Missing exact Kunst distribution authorization")
    approved = approval["images"]
    if (len(approved) != 5 or {x["id"] for x in approved} != expected_ids
            or len({x["path"] for x in approved}) != 5
            or len(rows) != 5 or approval["total_bytes"] != 2673556
            or sum(x["bytes"] for x in rows) != 2673556):
        raise ValueError("Unexpected Kunst approved scope")
    expected = sorted(({k: x[k] for k in ("path", "bytes", "sha256", "key", "content_type")}
                       for x in approved), key=lambda x: x["path"])
    if sorted(rows, key=lambda x: x["path"]) != expected:
        raise ValueError("Kunst approval differs from current bytes")


def validate_batch15_approval(root, approval):
    """Fail closed unless all 15 explicitly authorized IDs and exact bytes match."""
    if (approval["schema"] != "history-go-r2-public-distribution-approval-v1"
            or approval["category"] != BATCH15_SCOPE
            or approval["approved_at"] != "2026-12-17"
            or approval["source_commit"] != "f730ca0ecbe30fb030199cb72dc1c9f7d325e945"
            or approval["user_statement"] != BATCH15_STATEMENT
            or approval["approved_for_upload"] is not True
            or approval["preserve_github_originals"] is not True
            or approval["approved_for_pages_exclusion"] is not False
            or approval["production_enabled"] is not False
            or approval["physical_ipad_acceptance"] is not False):
        raise ValueError("Missing exact batch-15 distribution authorization")
    approved = approval["images"]
    expected = {(category, badge_id) for category, ids in BATCH15_IDS.items() for badge_id in ids}
    if (len(approved) != 15 or {(x["category"], x["id"]) for x in approved} != expected
            or len({x["path"] for x in approved}) != 15
            or approval["total_bytes"] != 7798688
            or sum(x["bytes"] for x in approved) != 7798688):
        raise ValueError("Unexpected batch-15 approved scope")
    selected = []
    for category, ids in BATCH15_IDS.items():
        rows = {row["path"]: row for row in inventory(root, category)}
        mapping = json.loads((root / f"data/badges/{category}.json").read_text(encoding="utf-8"))["subBadgeImages"]
        for entry in approved:
            if entry["category"] != category:
                continue
            if entry["id"] not in ids or mapping.get(entry["id"]) != entry["path"]:
                raise ValueError("Batch-15 active badge mapping changed")
            row = rows.get(entry["path"])
            if row is None or row != {k: entry[k] for k in ("path", "bytes", "sha256", "key", "content_type")}:
                raise ValueError("Batch-15 approved bytes changed")
            raw = (root / row["path"]).read_bytes()
            blob = hashlib.sha1(f"blob {len(raw)}\0".encode("ascii") + raw).hexdigest()
            if blob != entry["git_blob"] or hashlib.sha256(raw).hexdigest() != row["sha256"]:
                raise ValueError("Batch-15 approved Git blob changed")
            selected.append(row)
    return sorted(selected, key=lambda row: row["path"])


def batch15_inventory(root):
    approval = json.loads((root / BATCH15_APPROVAL).read_text(encoding="utf-8"))
    return validate_batch15_approval(root, approval)


def authorized_upload(root, category, rows):
    if category == "kunst-originalillustrasjoner":
        approval = json.loads((root / "docs/R2_KUNST_PUBLIC_DISTRIBUTION_APPROVAL_20261215.json").read_text(encoding="utf-8"))
        validate_kunst_upload_approval(rows, approval)
    elif category == BATCH15_SCOPE:
        if rows != batch15_inventory(root):
            raise ValueError("Upload rows differ from the exact batch-15 authorization")
    elif category not in {"musikk", "litteratur-undermerker"}:
        raise ValueError("Selected pilot is inventory-only")
    return upload(root, rows)


def config():
    endpoint = os.environ["R2_ENDPOINT"].rstrip("/")
    bucket = os.environ["R2_BUCKET"]
    public = os.environ["R2_PUBLIC_BASE"].rstrip("/")
    if not re.fullmatch(r"https://[a-f0-9]{32}\.r2\.cloudflarestorage\.com", endpoint):
        raise ValueError("Expected Cloudflare R2 S3 endpoint")
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,61}[a-z0-9]", bucket):
        raise ValueError("Invalid bucket name")
    u = urlsplit(public)
    if u.scheme != "https" or not u.hostname or u.username or u.password or u.query or u.fragment or u.path:
        raise ValueError("Expected HTTPS bucket public origin")
    for env in ("AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"):
        if not os.environ.get(env):
            raise ValueError(f"Missing {env}")
    return endpoint, bucket, public

def upload(root, rows):
    endpoint, bucket, public = config()
    for row in rows:
        file = root / row["path"]
        if hashlib.sha256(file.read_bytes()).hexdigest() != row["sha256"]:
            raise ValueError("Source changed during inventory")
        subprocess.run(["aws", "s3", "cp", str(file), f"s3://{bucket}/{row['key']}",
                        "--endpoint-url", endpoint, "--region", "auto",
                        "--content-type", row["content_type"], "--cache-control",
                        "public,max-age=31536000,immutable", "--only-show-errors",
                        "--no-progress"], check=True)
        url = public + "/" + quote(row["key"], safe="/")
        request = Request(url, headers={
            "Accept-Encoding": "identity",
            "User-Agent": "HistoryGo-R2-Media-Pilot/1.0",
        })
        try:
            with urlopen(request, timeout=60) as res:
                if res.status != 200 or res.geturl() != url or res.headers.get_content_type() != row["content_type"]:
                    raise ValueError(f"Unexpected public response for {row['path']}")
                raw = res.read(row["bytes"] + 1)
        except HTTPError as exc:
            # Log only bounded, non-secret diagnostics; never accept an error as a verified image.
            ray = exc.headers.get("CF-Ray", "unavailable") if exc.headers else "unavailable"
            raise RuntimeError(
                f"Public read failed for {row['path']}: HTTP {exc.code}; CF-Ray={ray}"
            ) from exc
        if len(raw) != row["bytes"] or hashlib.sha256(raw).hexdigest() != row["sha256"]:
            raise ValueError(f"Public bytes differ for {row['path']}")
        row["verified_url"] = url
    return rows

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--category", choices=(*SCOPES, "musikk-steder", "litteratur-undermerker", "kunst-originalillustrasjoner", BATCH15_SCOPE), default="musikk")
    parser.add_argument("--upload", action="store_true")
    parser.add_argument("--report", type=Path, required=True)
    args = parser.parse_args()
    if args.upload and args.category not in {"musikk", "kunst-originalillustrasjoner", "litteratur-undermerker", BATCH15_SCOPE}:
        parser.error("Selected pilot is inventory-only until provenance and runtime acceptance are approved")
    rows = inventory(ROOT, args.category)
    if args.upload:
        authorized_upload(ROOT, args.category, rows)
    report = {"version": 1, "category": args.category, "mode": "verified-mirror" if args.upload else "inventory",
              "source_commit": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip(),
              "total_bytes": sum(x["bytes"] for x in rows), "images": rows}
    args.report.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{report['mode']}: {len(rows)} images, {report['total_bytes']} bytes")

if __name__ == "__main__":
    main()
