#!/usr/bin/env python3
"""Recheck fixed public sources against a verified archive; never activate content."""
import argparse
from datetime import datetime, timezone
import importlib.util
import json
import os
from pathlib import Path
import tempfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('archive', ROOT / 'scripts/archive-fagverk-source-evidence.py')
store = importlib.util.module_from_spec(spec)
spec.loader.exec_module(store)
acquire = store.acquire


def affected(candidate, sid):
    claims = {c['id'] for c in candidate['claims'] if sid in c['sourceIds']}
    products = []
    for kind in ('article', 'terms', 'quiz'):
        for item in candidate[kind]:
            matched = sorted(claims.intersection(item['claimIds']))
            if matched:
                products.append({'kind': kind, 'id': item['id'], 'claimIds': matched})
    return sorted(claims), products


def recheck(root, baseline, fetch=acquire.fetch_source, now=None):
    root = store.private_dir(root)
    previous = store.restore(root, baseline)
    plan = json.loads(acquire.PLAN.read_text(encoding='utf-8'))
    candidate_bytes = (ROOT / plan['candidate']).read_bytes()
    candidate = json.loads(candidate_bytes)
    documents, rows = {}, []
    for source in previous['sources']:
        sid = source['id']
        claims, products = affected(candidate, sid)
        row = {'id': sid, 'previousSha256': source['sha256'],
               'currentSha256': None, 'missingAnchorLocators': [],
               'claimIds': [], 'products': [], 'status': 'unavailable'}
        try:
            raw = fetch(acquire.URLS[sid])
            acquire.require(isinstance(raw, bytes) and 0 < len(raw) <= acquire.LIMIT, 'Invalid source bytes')
            row['currentSha256'] = acquire.sha(raw)
            parser = acquire.TextParser()
            parser.feed(raw.decode('utf-8', errors='strict'))
            parser.close()
            normalized = acquire.normalize(''.join(parser.parts))
            row['normalizedTextChanged'] = acquire.sha(normalized.encode()) != source['normalizedTextSha256']
            for a in source['anchors']:
                count = normalized.count(a['anchor'])
                if not 0 < count <= 20:
                    row['missingAnchorLocators'].append(a['locatorDeclared'])
            if row['missingAnchorLocators']:
                row['status'] = 'anchor-deviation'
            else:
                documents[sid] = raw
                row['status'] = ('unchanged' if row['currentSha256'] == source['sha256']
                                 else 'text-changed' if row['normalizedTextChanged'] else 'raw-changed')
        except Exception as exc:
            # Error class only: no response bodies or credentials in journal.
            row['errorClass'] = type(exc).__name__
        if row['status'] != 'unchanged':
            row['claimIds'], row['products'] = claims, products
        rows.append(row)

    new_digest = None
    if set(documents) == set(acquire.URLS):
        rebuilt = acquire.build_evidence(candidate_bytes, plan, documents)
        data = (json.dumps(rebuilt, ensure_ascii=False, separators=(',', ':')) + '\n').encode()
        new_digest = acquire.sha(data)
        with tempfile.TemporaryDirectory(dir=root) as tmp:
            path = Path(tmp) / 'evidence.json'
            fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(fd, 'wb') as handle:
                handle.write(data)
            store.archive(root, path, new_digest)
    impacted = sorted({p['id'] for row in rows for p in row['products']})
    return {'schema': 'hg-fagverk-source-recheck-v1',
            'checkedAt': now or datetime.now(timezone.utc).isoformat(),
            'baselineSha256': baseline, 'newEvidenceSha256': new_digest,
            'candidateSha256': previous['candidateSha256'], 'sources': rows,
            'affectedProductIds': impacted,
            'counts': {'sources': len(rows), 'deviations': sum(r['status'] != 'unchanged' for r in rows),
                       'affectedProducts': len(impacted)},
            'requiresEditorialReview': bool(impacted), 'baselinePromoted': False,
            'publicationAllowed': False, 'runtimeAllowed': False,
            'independentApproval': False, 'registerImportAllowed': False, 'canonicalWrites': 0}


def journal(root, report):
    root = store.private_dir(root)
    data = (json.dumps(report, sort_keys=True, ensure_ascii=False) + '\n').encode()
    digest = acquire.sha(data)
    target = root / ('recheck-' + digest + '.json')
    fd, temp = tempfile.mkstemp(prefix='.recheck-', dir=root)
    try:
        with os.fdopen(fd, 'wb') as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        try:
            os.link(temp, target, follow_symlinks=False)
        except FileExistsError:
            if store.read_private(target) != data:
                raise ValueError('Journal integrity mismatch')
        dfd = os.open(root, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(dfd)
        finally:
            os.close(dfd)
    finally:
        os.unlink(temp)
    return digest


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('root', type=Path)
    parser.add_argument('baseline')
    args = parser.parse_args()
    report = recheck(args.root, args.baseline)
    digest = journal(args.root, report)
    print(json.dumps({'journalSha256': digest, 'counts': report['counts'],
                      'newEvidenceSha256': report['newEvidenceSha256'],
                      'requiresEditorialReview': report['requiresEditorialReview'],
                      'publicationAllowed': False}))
    return 2 if report['counts']['deviations'] else 0


if __name__ == '__main__':
    raise SystemExit(main())
