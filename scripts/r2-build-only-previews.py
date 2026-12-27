#!/usr/bin/env python3
"""Experiment on a generated Pages copy only. No upload or production authority."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
from PIL import Image, ImageChops, ImageOps, ImageStat, PngImagePlugin


def require(condition, message):
    if not condition:
        raise ValueError(message)


def dig(data):
    return hashlib.sha256(data).hexdigest()


def git_blob(data):
    return hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest()


def display_error(a, b, background, max_edge):
    a = a.convert("RGBA")
    ratio = min(1, max_edge / max(a.size))
    size = tuple(max(1, round(v * ratio)) for v in a.size)

    def render(im):
        resized = im.convert("RGBA").resize(size, Image.Resampling.LANCZOS)
        return Image.alpha_composite(Image.new("RGBA", size, background + (255,)), resized).convert("RGB")

    return sum(ImageStat.Stat(ImageChops.difference(render(a), render(b))).mean) / 3


def encode_preview(raw, group, extension):
    # R10: try a smaller same-format PNG display fallback without relaxing
    # the existing 750px visual / exact resized-pixel and metadata gates.
    # A failed or larger candidate must not replace a valid R9 fallback.
    previous, detail = _encode_preview_at_edge(raw, group, extension)
    if group == "badge_archive":
        for edge in (512, 640):
            candidate, candidate_detail = _encode_preview_at_edge(raw, group, extension, edge_override=edge)
            if len(candidate) < len(previous) and _badge_tighter_valid(raw, candidate, edge):
                return candidate, candidate_detail | {
                    "previous_badge_fallback_bytes": len(previous),
                    "previous_badge_fallback_sha256": dig(previous),
                    "selected_badge_edge": edge
                }
        return previous, detail | {
            "previous_badge_fallback_bytes": len(previous),
            "previous_badge_fallback_sha256": dig(previous),
            "selected_badge_edge": None
        }
    if group != "png_display":
        return previous, detail
    tighter, tighter_detail = _encode_preview_at_edge(raw, group, extension, edge_override=900)
    selected = len(tighter) < len(previous)
    chosen, info = (tighter, tighter_detail) if selected else (previous, detail)
    return chosen, info | {
        "previous_png_fallback_bytes": len(previous),
        "previous_png_fallback_sha256": dig(previous),
        "selected_tighter_png": selected
    }


def _badge_tighter_valid(raw, candidate, edge):
    # Additional requirements for R11 only. A previous accepted fallback
    # remains untouched if the tighter image does not preserve the metadata,
    # full frame, alpha, and (for lossless PNG) every resized pixel.
    with Image.open(io.BytesIO(raw)) as source, Image.open(io.BytesIO(candidate)) as decoded:
        source.load()
        decoded.load()
        if source.format != decoded.format or source.mode != decoded.mode or source.info != decoded.info:
            return False
        target = ImageOps.contain(source, (edge, edge), Image.Resampling.LANCZOS)
        if decoded.size != target.size or decoded.getchannel("A").tobytes() != target.getchannel("A").tobytes():
            return False
        return source.format != "PNG" or decoded.tobytes() == target.tobytes()


def _encode_preview_at_edge(raw, group, extension, edge_override=None):
    mode = {".png": "PNG", ".webp": "WEBP", ".jpg": "JPEG", ".jpeg": "JPEG"}.get(extension.lower())
    allowed = {"badge_archive": {"PNG", "WEBP"}, "portrait": {"JPEG"}, "nature": {"WEBP"}, "png_display": {"PNG"}, "webp_display": {"WEBP"}, "jpeg_display": {"JPEG"}, "webp_medium": {"WEBP"}, "jpeg_medium": {"JPEG"}, "png_medium": {"PNG"}, "map_display": {"WEBP"}}
    require(mode in allowed.get(group, set()), "Unsupported preview format")
    with Image.open(io.BytesIO(raw)) as source:
        require(source.format == mode and getattr(source, "n_frames", 1) == 1,
                "Unsupported or multi-frame source")
        require(group != "badge_archive" or source.mode == "RGBA", "Badge alpha missing")
        require(group != "nature" or source.mode in {"RGB", "RGBA"}, "Nature image mode invalid")
        require(group not in {"png_display","png_medium"} or (source.mode in {"RGB", "RGBA"} and not getattr(source, "text", {})), "PNG mode/metadata hold")
        if group in {"webp_display", "jpeg_display", "webp_medium", "jpeg_medium", "map_display"}:
            require(not ({"exif", "xmp", "photoshop"} & source.info.keys()),
                    "EXIF/XMP/Photoshop metadata review hold")
            require(source.mode in ({"RGB", "RGBA"} if group in {"webp_display","webp_medium","map_display"} else {"RGB"}), "Display mode hold")
        orig = ImageOps.exif_transpose(source) if mode == "JPEG" else source.copy()
        edge = {"badge_archive": 768, "portrait": 1600, "nature": 1024, "png_display": 1280, "webp_display": 1024, "jpeg_display": 1280, "webp_medium": 900, "jpeg_medium": 900, "png_medium": 900, "map_display": 384}[group]
        if edge_override is not None:
            require((group == "png_display" and edge_override == 900) or (group == "badge_archive" and edge_override in {512, 640}), "Unsupported tighter preview policy")
            edge = edge_override
        if mode == "JPEG" and max(orig.size) <= edge:
            return raw, {"reason": "unchanged_display_size", "format": mode,
                         "source_dimensions": list(orig.size), "fallback_dimensions": list(orig.size),
                         "display_mae": [0.0], "alpha_exact_after_resize": None}
        target = ImageOps.contain(orig, (edge, edge), Image.Resampling.LANCZOS) if max(orig.size) > edge else orig.copy()
        stream = io.BytesIO()
        icc = source.info.get("icc_profile")
        if mode == "PNG":
            info = PngImagePlugin.PngInfo()
            for key, value in getattr(source, "text", {}).items():
                if isinstance(value, str):
                    info.add_itxt(key, value)
            options = {"format": mode, "optimize": True, "compress_level": 9, "pnginfo": info}
            for key in ("icc_profile", "dpi", "exif", "transparency"):
                if key in source.info:
                    options[key] = source.info[key]
        elif mode == "WEBP":
            options = {"format": mode, "quality": 92 if group in {"nature","map_display"} else 90, "alpha_quality": 100, "method": 5 if group == "nature" else 4, "exact": True}
            for key in ("icc_profile", "exif", "xmp"):
                if source.info.get(key):
                    options[key] = source.info[key]
        else:
            target = target.convert("RGB")
            options = {"format": mode, "quality": 90 if group in {"jpeg_display","jpeg_medium"} else 88, "optimize": True, "progressive": True}
            if icc:
                options["icc_profile"] = icc
            if group in {"jpeg_display","jpeg_medium"} and "dpi" in source.info:
                options["dpi"] = source.info["dpi"]
        target.save(stream, **options)
        candidate = stream.getvalue()
        accepted = False
        reason = "unchanged_smaller_or_exact"
        alpha = None if mode == "JPEG" else True
        errors = [0.0] if mode == "JPEG" else [0.0, 0.0]
        if len(candidate) < len(raw):
            with Image.open(io.BytesIO(candidate)) as decoded:
                decoded.load()
                require(decoded.format == mode and decoded.size == target.size, "Preview format/size changed")
                if group == "badge_archive":
                    require(decoded.mode == "RGBA", "Preview alpha lost")
                    alpha = not ImageChops.difference(decoded.getchannel("A"), target.getchannel("A")).getbbox()
                if group == "nature":
                    require(decoded.mode == source.mode, "Nature image mode changed")
                    alpha = not ImageChops.difference(decoded.convert("RGBA").getchannel("A"), target.convert("RGBA").getchannel("A")).getbbox()
                    require(all(decoded.info.get(k) == source.info.get(k) for k in ("icc_profile", "exif", "xmp")),
                            "Nature image metadata changed")
                if group in {"png_display","png_medium"}:
                    alpha = (decoded.mode == target.mode and decoded.tobytes() == target.tobytes()
                             and all(decoded.info.get(k) == source.info.get(k)
                                     for k in ("icc_profile", "dpi", "exif", "transparency")))
                metadata_ok = True
                if group in {"webp_display","webp_medium","map_display"}:
                    alpha = (decoded.mode == source.mode and not ImageChops.difference(
                        decoded.convert("RGBA").getchannel("A"), target.convert("RGBA").getchannel("A")).getbbox())
                    metadata_ok = all(decoded.info.get(k) == source.info.get(k) for k in ("icc_profile", "background", "loop"))
                if group in {"jpeg_display","jpeg_medium"}:
                    metadata_ok = all(decoded.info.get(k) == source.info.get(k) for k in ("icc_profile", "dpi"))
                if not metadata_ok:
                    reason = "metadata_preservation_hold"
                elif alpha is False:
                    reason = "alpha_difference_hold"
                else:
                    backgrounds = [(0, 0, 0)] if mode == "JPEG" else [(0, 0, 0), (255, 255, 255)]
                    errors = [display_error(orig, decoded, bg, 250 if group == "map_display" else 750 if group in {"png_display","png_medium"} else 600 if group in {"webp_display", "jpeg_display", "webp_medium", "jpeg_medium"} else 500 if mode == "JPEG" or group == "nature" else 384) for bg in backgrounds]
                    accepted = max(errors) <= (2.0 if group in {"png_display","png_medium","map_display"} else 2.5 if group in {"nature", "webp_display", "jpeg_display", "webp_medium", "jpeg_medium"} else 3.0)
                    reason = "preview_full_frame_proportional" if accepted else "visual_error_threshold_hold"
        if not accepted:
            candidate = raw
            errors = [0.0] if mode == "JPEG" else [0.0, 0.0]
            alpha = None if mode == "JPEG" else True
        return candidate, {"reason": reason, "format": mode, "source_dimensions": list(orig.size),
                           "fallback_dimensions": list(target.size if accepted else orig.size),
                           "display_mae": errors, "alpha_exact_after_resize": alpha}


def validated_paths(root, site, row):
    value = row.get("path")
    p = PurePosixPath(value) if isinstance(value, str) else PurePosixPath()
    require(value and p.as_posix() == value and not p.is_absolute() and ".." not in p.parts
            and "\\" not in value, "Unsafe preview path")
    group = row.get("group")
    if group == "badge_archive":
        require(p.parts[:2] == ("bilder", "merker") and
                row.get("active_canonical_refs") == 0 and row.get("direct_runtime_refs") == 0,
                "Archive preview scope violation")
    elif group == "portrait":
        require((p.parts[:3] in {("bilder", "kort", "people"), ("bilder", "people", "criciuma")} and len(p.parts) == 4)
                or (p.parts[:2] == ("bilder", "people") and len(p.parts) == 3),
                "Portrait preview scope violation")
    elif group == "nature":
        require(p.parts[:3] in {("bilder", "natur", "fauna"), ("bilder", "natur", "flora"), ("bilder", "natur", "insekter")}
                and p.suffix.lower() == ".webp" and row.get("exact_original_art_evidence") is True,
                "Nature preview scope violation")
    elif group in {"png_display","png_medium"}:
        require(p.parts[:2] in {("bilder", "kort"), ("bilder", "places"), ("bilder", "QuizCards"), ("bilder", "merker"), ("bilder", "natur"), ("bilder", "people")}
                and p.suffix.lower() == ".png" and row.get("same_format_candidate_only") is True
                and (group != "png_medium" or ("original" not in value.lower() and not any(x in {"source","master","backup"} for x in map(str.lower,p.parts[:-1])))),
                "PNG display preview scope violation")
    elif group in {"webp_display", "jpeg_display", "webp_medium", "jpeg_medium"}:
        expected = {".webp"} if group in {"webp_display","webp_medium","map_display"} else {".jpg", ".jpeg"}
        allowed = p.parts[:2] in {("bilder", "places"), ("bilder", "natur"), ("bilder", "merker")} or p.parts[:3] == ("bilder", "kort", "people")
        if group in {"webp_medium", "jpeg_medium"}:
            allowed = allowed or p.parts[:2] in {("bilder","steder"),("bilder","people")} or p.parts[:3] in {
                ("bilder","kort","objects"),("bilder","kort","structures"),("bilder","kort","places")}
        require(allowed and p.suffix.lower() in expected and row.get("same_format_candidate_only") is True
                and not any(x in {"source", "original", "master"} for x in map(str.lower, p.parts[:-1]))
                and "_original." not in p.name.lower() and (group not in {"webp_medium", "jpeg_medium"} or "original" not in value.lower()), "Review-only display scope violation")
    elif group == "map_display":
        require(p.parts[:3] == ("bilder","kart","steder") and len(p.parts) == 4
                and p.suffix.lower() == ".webp" and row.get("same_format_candidate_only") is True
                and "original" not in value.lower(), "Map preview scope violation")
    else:
        raise ValueError("Unknown preview group")
    require(row.get("approved_for_upload") is False and row.get("approved_for_pages_exclusion") is False,
            "Unexpected release authority")
    source, dest = root / p, site / p
    require(source.is_file() and dest.is_file() and source.resolve() == source and dest.resolve() == dest,
            "Missing or symlinked file")
    require(not source.samefile(dest), "Preview must not hard-link to original")
    return source, dest, p


def apply_preview(root, site, manifest):
    root, site = Path(root).resolve(), Path(site).resolve()
    require(root.is_dir() and site.is_dir() and site.name == "r2-preview-site"
            and root != site and root not in site.parents and site not in root.parents,
            "Expected a separate generated r2-preview-site directory")
    require(manifest.get("schema") == "history-go-r2-build-preview-only-v1"
            and manifest.get("preview_only") is True and manifest.get("release_authorized") is False,
            "Not an authorized measurement-only manifest")
    rows = manifest.get("rows", [])
    require(rows and manifesto_count(manifest, rows), "Invalid preview manifest count")
    seen = set()
    prepared = []
    # Validate every row before modifying any output. No source file writes.
    for row in rows:
        source, dest, path = validated_paths(root, site, row)
        require(path.as_posix() not in seen, "Duplicate preview path")
        seen.add(path.as_posix())
        original = source.read_bytes()
        require(type(row.get("bytes")) is int and len(original) == row["bytes"] and
                dig(original) == row.get("sha256") and git_blob(original) == row.get("git_blob") and
                dest.read_bytes() == original, f"Source or generated site mismatch: {path}")
        prepared.append((row, source, dest, path))

    def compute(item):
        row, source, dest, path = item
        # Re-read after validation and before encoding, in case anything moved.
        data = source.read_bytes()
        require(dig(data) == row["sha256"], f"Source changed: {path}")
        fallback, info = encode_preview(data, row["group"], path.suffix)
        return item, fallback, {**info, "path": path.as_posix(), "group": row["group"],
                                "original_bytes": len(data), "fallback_bytes": len(fallback),
                                "original_sha256": row["sha256"], "fallback_sha256": dig(fallback)}

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(compute, prepared))
    output = []
    for (row, source, dest, path), fallback, info in results:
        require(dest.resolve() == dest and not source.samefile(dest)
                and dig(dest.read_bytes()) == row["sha256"], f"Site changed: {path}")
        if len(fallback) < row["bytes"]:
            dest.write_bytes(fallback)
        require(dig(source.read_bytes()) == row["sha256"] and dig(dest.read_bytes()) == info["fallback_sha256"],
                f"Post-preview integrity mismatch: {path}")
        output.append(info)
    total = sum(x["original_bytes"] for x in output)
    fallback_bytes = sum(x["fallback_bytes"] for x in output)
    return {"schema": "history-go-r2-build-preview-report-v1", "release_authorized": False,
            "pages_exclusion_authorized": False, "count": len(output),
            "original_bytes": total, "fallback_bytes": fallback_bytes,
            "raw_source_reduction": total - fallback_bytes, "rows": output}


def manifesto_count(manifest, rows):
    return type(manifest.get("count")) is int and manifest["count"] == len(rows)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root", required=True, type=Path)
    p.add_argument("--site", required=True, type=Path)
    p.add_argument("--manifest", required=True, type=Path)
    p.add_argument("--report", required=True, type=Path)
    args = p.parse_args()
    report = apply_preview(args.root, args.site, json.loads(args.manifest.read_text(encoding="utf-8")))
    args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: v for k, v in report.items() if k != "rows"}))


if __name__ == "__main__":
    main()
