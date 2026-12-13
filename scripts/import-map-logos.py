#!/usr/bin/env python3
"""Validate and stage History Go map-logo intake ZIPs. Never activate artwork."""
import argparse
import hashlib
import json
import re
import stat
import zipfile
from pathlib import Path


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def git_blob(data):
    return hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest()


def load_intake(archives):
    require(len(archives) in (1, 2), 'Expected one batch or two legacy packages')
    single = len(archives) == 1
    parts, records, files = set(), [], {}
    for archive in archives:
        with zipfile.ZipFile(archive) as z:
            infos = z.infolist()
            names = [i.filename for i in infos]
            require(len(names) == len(set(names)), 'Duplicate ZIP member')
            require(len(names) <= 65, 'Too many ZIP members')
            for i in infos:
                require(i.file_size <= 2_000_000 and i.compress_type == zipfile.ZIP_STORED, 'Unexpected ZIP member size or compression')
                require(not stat.S_ISLNK(i.external_attr >> 16), 'ZIP symlink rejected')
            manifest = json.loads(z.read('manifest.json'))
            expected_type = 'historygo-map-logo-intake-batch' if single else 'historygo-map-logo-intake'
            require(manifest.get('version') == 1 and manifest.get('type') == expected_type, 'Unknown intake format')
            part = manifest.get('part')
            expected_parts = 1 if single else 2
            require(manifest.get('parts') == expected_parts and part in range(1, expected_parts + 1) and part not in parts, 'Invalid or duplicate package part')
            parts.add(part)
            require(manifest.get('approved') == [], 'Intake must not approve images')
            batch = manifest['candidates']
            require(isinstance(batch, list) and (1 <= len(batch) <= 32 if single else len(batch) == 8), 'Invalid batch size')
            expected = {'manifest.json'}
            for row in batch:
                variant = row['variantId']
                require(re.fullmatch(r'[a-z0-9_]+-v[1-9][0-9]*', variant), 'Invalid variant ID')
                src = 'bilder/kart/steder/' + variant + '.webp'
                require(row['src'] == src and src not in files, 'Duplicate or invalid variant path')
                require(row.get('approved') is False, 'Unexpected approval')
                require(row.get('placeId') is None or re.fullmatch(r'[a-z0-9_-]+', row['placeId']), 'Invalid Place-ID')
                data = z.read(src)
                require(len(data) == row['bytes'] and sha256(data) == row['sha256'] and git_blob(data) == row['gitBlob'], 'Hash or size mismatch: ' + src)
                require(len(data) >= 30 and data[:4] == b'RIFF' and data[8:16] == b'WEBPVP8X' and data[20] & 16, 'Expected WebP with alpha: ' + src)
                width = 1 + int.from_bytes(data[24:27], 'little')
                height = 1 + int.from_bytes(data[27:30], 'little')
                require((width, height) == (row['width'], row['height']) and max(width, height) <= 512, 'Invalid image dimensions: ' + src)
                expected.add(src)
                files[src] = data
                records.append(row)
            require(set(names) == expected, 'Unexpected ZIP members')
    require(parts == ({1} if single else {1, 2}) and (1 <= len(records) <= 32 if single else len(records) == 16), 'Incomplete intake')
    return records, files


def run(root, archives, apply=False):
    root = root.resolve()
    records, files = load_intake(archives)
    register = root / 'data/places/map-logos.json'
    require(register.resolve().is_relative_to(root), 'Unsafe registry path')
    registry = json.loads(register.read_text())
    require(registry.get('version') == 1 and isinstance(registry.get('approved'), list), 'Invalid map-logo register')
    manifest = json.loads((root / 'data/places/manifest.json').read_text())
    old = {r['variantId']: r for r in registry.get('intakeVariants', [])}
    require(len(old) == len(registry.get('intakeVariants', [])), 'Duplicate existing variant')
    for row in records:
        row = dict(row)
        pid = row['placeId']
        if pid is not None:
            paths = [p for p in manifest['files'] if p.endswith('/' + pid + '.json')]
            require(len(paths) == 1, 'Place-ID missing or ambiguous: ' + pid)
            path = 'data/' + paths[0]
            require((root / path).resolve().is_relative_to(root), 'Unsafe canonical file path')
            place = json.loads((root / path).read_text())
            require(place.get('id') == pid, 'Canonical ID mismatch: ' + pid)
            row.update(placeFile=path, canonicalName=place.get('name', place.get('title')))
        else:
            require(row['review'] == 'canonical_id_review', 'Unknown place without review flag')
        row['visualReview'] = {'approved': False, 'status': 'awaiting_reference_review'}
        existing = old.get(row['variantId'])
        require(existing is None or existing == row, 'Existing variant metadata differs: ' + row['variantId'])
        old[row['variantId']] = row
    for src, data in files.items():
        dest = root / src
        require(dest.resolve().is_relative_to(root), 'Unsafe destination')
        require(not dest.exists() or dest.read_bytes() == data, 'Refusing overwrite: ' + src)
    if apply:
        for src, data in files.items():
            dest = root / src
            dest.parent.mkdir(parents=True, exist_ok=True)
            if not dest.exists():
                with dest.open('xb') as f:
                    f.write(data)
        registry['intakeVariants'] = list(old.values())
        temp = register.with_suffix('.json.tmp')
        require(not temp.exists(), 'Temporary registry already exists')
        with temp.open('x', encoding='utf-8') as f:
            f.write(json.dumps(registry, ensure_ascii=False, indent=2) + '\n')
        temp.replace(register)
    return {'variants': len(records), 'identifiedPlaces': len({r['placeId'] for r in records if r['placeId']}), 'approvedUnchanged': len(registry['approved']), 'applied': apply}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archives', nargs='+', type=Path)
    parser.add_argument('--root', type=Path, default=Path.cwd())
    parser.add_argument('--apply', action='store_true', help='Write validated new variants; default is dry-run')
    args = parser.parse_args()
    print(json.dumps(run(args.root, args.archives, args.apply)))
