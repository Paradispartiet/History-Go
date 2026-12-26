#!/usr/bin/env python3
"""Private, content-addressed archive for review-only V62 evidence."""
import argparse
import base64
import importlib.util
import json
import os
from pathlib import Path
import re
import stat
import tempfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('acquire', ROOT / 'scripts/acquire-fagverk-measurement-sources.py')
acquire = importlib.util.module_from_spec(spec)
spec.loader.exec_module(acquire)
MAX_BYTES = 16 * 1024 * 1024


def private_dir(path):
    path = Path(path)
    if not path.is_absolute() or path.is_symlink():
        raise ValueError('Absolute nonsymlink private directory required')
    path = path.resolve(strict=True)
    info = path.stat()
    if path.is_relative_to(ROOT) or not stat.S_ISDIR(info.st_mode) or info.st_mode & 0o077 or info.st_uid != os.getuid():
        raise ValueError('Owner-only directory outside repository required')
    return path


def read_private(path):
    path = Path(path)
    parent = private_dir(path.parent)
    fd = os.open(parent / path.name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, 'rb') as handle:
        info = os.fstat(handle.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_mode & 0o077 or info.st_uid != os.getuid():
            raise ValueError('Owner-only regular file required')
        data = handle.read(MAX_BYTES + 1)
    if not 0 < len(data) <= MAX_BYTES:
        raise ValueError('Invalid evidence length')
    return data


def validate(data, expected):
    if not re.fullmatch(r'[0-9a-f]{64}', expected) or acquire.sha(data) != expected:
        raise ValueError('Evidence SHA-256 mismatch')
    evidence = json.loads(data)
    plan = json.loads(acquire.PLAN.read_text(encoding='utf-8'))
    candidate = (ROOT / plan['candidate']).read_bytes()
    records = evidence['sources']
    documents = {s['id']: base64.b64decode(s['rawBase64'], validate=True) for s in records}
    if len(documents) != len(records):
        raise ValueError('Duplicate source')
    rebuilt = acquire.build_evidence(candidate, plan, documents)
    # Canonical object equality also checks offsets, hashes, source scope and all review gates.
    if json.dumps(evidence, sort_keys=True) != json.dumps(rebuilt, sort_keys=True):
        raise ValueError('Evidence reconstruction mismatch')
    return rebuilt


def archive(root, source, expected):
    root = private_dir(root)
    data = read_private(source)
    evidence = validate(data, expected)
    dest = root / (expected + '.json')
    fd, temp = tempfile.mkstemp(prefix='.pending-', dir=root)
    try:
        with os.fdopen(fd, 'wb') as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        try:
            os.link(temp, dest, follow_symlinks=False)
            status = 'archived'
        except FileExistsError:
            if read_private(dest) != data:
                raise ValueError('Existing archive does not match')
            status = 'already-archived'
        dfd = os.open(root, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(dfd)
        finally:
            os.close(dfd)
    finally:
        os.unlink(temp)
    return {'status': status, 'sha256': expected, 'counts': evidence['counts'], 'publicationAllowed': False}


def restore(root, digest):
    root = private_dir(root)
    if not re.fullmatch(r'[0-9a-f]{64}', digest):
        raise ValueError('Invalid archive key')
    data = read_private(root / (digest + '.json'))
    return validate(data, digest)


def compare(root, before, after):
    old, new = restore(root, before), restore(root, after)
    previous = {s['id']: s for s in old['sources']}
    changes = []
    for s in new['sources']:
        p = previous[s['id']]
        changes.append({'id': s['id'], 'rawChanged': p['sha256'] != s['sha256'],
                        'normalizedTextChanged': p['normalizedTextSha256'] != s['normalizedTextSha256']})
    return {'before': before, 'after': after, 'sources': changes,
            'requiresEditorialReview': any(x['rawChanged'] for x in changes),
            'publicationAllowed': False, 'independentApproval': False}


def main():
    parser = argparse.ArgumentParser()
    subs = parser.add_subparsers(dest='operation', required=True)
    for op in ('archive', 'verify', 'compare'):
        p = subs.add_parser(op)
        p.add_argument('root', type=Path)
        if op == 'archive':
            p.add_argument('source', type=Path)
        p.add_argument('digest')
        if op == 'compare':
            p.add_argument('after')
    a = parser.parse_args()
    if a.operation == 'archive':
        report = archive(a.root, a.source, a.digest)
    elif a.operation == 'verify':
        result = restore(a.root, a.digest)
        report = {'sha256': a.digest, 'counts': result['counts'], 'verified': True, 'publicationAllowed': False}
    else:
        report = compare(a.root, a.digest, a.after)
    print(json.dumps(report, sort_keys=True))


if __name__ == '__main__':
    main()
