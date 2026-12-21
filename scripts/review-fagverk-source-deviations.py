#!/usr/bin/env python3
"""Offline editorial worklist for a verified V64 source recheck journal."""
import argparse
from html import escape
import importlib.util
import json
import os
from pathlib import Path
import re
import tempfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('recheck', ROOT / 'scripts/recheck-fagverk-source-evidence.py')
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
store, acquire = mod.store, mod.acquire
STATUSES = {'unchanged', 'raw-changed', 'text-changed', 'anchor-deviation', 'unavailable'}
DECISIONS = {'needs-revision', 'defer', 'reject', 'recommend-for-further-review'}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest_ok(value):
    return isinstance(value, str) and bool(re.fullmatch(r'[a-f0-9]{64}', value))


def worklist(root, digest):
    root = store.private_dir(root)
    require(digest_ok(digest), 'Invalid journal digest')
    data = store.read_private(root / ('recheck-' + digest + '.json'))
    require(acquire.sha(data) == digest, 'Journal digest mismatch')
    report = json.loads(data)
    require(report['schema'] == 'hg-fagverk-source-recheck-v1', 'Invalid journal schema')
    for flag in ('baselinePromoted', 'publicationAllowed', 'runtimeAllowed', 'independentApproval', 'registerImportAllowed'):
        require(report[flag] is False, 'Unsafe journal flag')
    require(report['canonicalWrites'] == 0, 'Unexpected canonical writes')
    old = store.restore(root, report['baselineSha256'])
    plan = json.loads(acquire.PLAN.read_text(encoding='utf-8'))
    candidate_bytes = (ROOT / plan['candidate']).read_bytes()
    candidate = json.loads(candidate_bytes)
    require(report['candidateSha256'] == old['candidateSha256'] == acquire.sha(candidate_bytes), 'Candidate mismatch')
    rows = report['sources']
    require(len(rows) == len(acquire.URLS) and {s['id'] for s in rows} == set(acquire.URLS), 'Invalid source membership')
    previous = {s['id']: s for s in old['sources']}
    complete = all(s['status'] not in ('unavailable', 'anchor-deviation') for s in rows)
    require(complete == bool(report['newEvidenceSha256']), 'Invalid archive completeness')
    new = store.restore(root, report['newEvidenceSha256']) if complete else None
    current = {s['id']: s for s in new['sources']} if new else {}
    impacted = {}
    for row in rows:
        sid, status = row['id'], row['status']
        require(status in STATUSES and row['previousSha256'] == previous[sid]['sha256'], 'Invalid source state')
        if complete:
            latest = current[sid]
            text_changed = latest['normalizedTextSha256'] != previous[sid]['normalizedTextSha256']
            expected = 'unchanged' if latest['sha256'] == previous[sid]['sha256'] else 'text-changed' if text_changed else 'raw-changed'
            require(status == expected and row['currentSha256'] == latest['sha256'] and row['normalizedTextChanged'] is text_changed, 'Archived drift mismatch')
        claims, products = mod.affected(candidate, sid) if status != 'unchanged' else ([], [])
        require(row['claimIds'] == claims and row['products'] == products, 'Impact mapping mismatch')
        for product in products:
            impacted.setdefault(product['id'], []).append({'id': sid, 'status': status, 'claimIds': product['claimIds']})
    require(report['affectedProductIds'] == sorted(impacted), 'Affected product mismatch')
    require(report['counts'] == {'sources': len(rows), 'deviations': sum(s['status'] != 'unchanged' for s in rows), 'affectedProducts': len(impacted)}, 'Count mismatch')
    require(report['requiresEditorialReview'] is bool(impacted), 'Review gate mismatch')
    products = []
    for kind in ('article', 'terms', 'quiz'):
        for item in candidate[kind]:
            if item['id'] in impacted:
                products.append({'id': item['id'], 'kind': kind, 'content': item, 'sources': impacted[item['id']]})
    return {'schema': 'hg-fagverk-source-editorial-worklist-v1', 'journalSha256': digest,
            'candidateSha256': report['candidateSha256'], 'baselineSha256': report['baselineSha256'],
            'newEvidenceSha256': report['newEvidenceSha256'], 'completeEvidenceVerified': complete,
            'products': products, 'counts': report['counts'], 'publicationAllowed': False,
            'runtimeAllowed': False, 'independentApproval': False, 'canonicalWrites': 0}


def write_once(root, filename, data):
    root = store.private_dir(root)
    fd, tmp = tempfile.mkstemp(prefix='.editorial-', dir=root)
    try:
        with os.fdopen(fd, 'wb') as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        try:
            os.link(tmp, root / filename, follow_symlinks=False)
            status = 'recorded'
        except FileExistsError:
            require(store.read_private(root / filename) == data, 'Existing record mismatch')
            status = 'already-recorded'
        dfd = os.open(root, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(dfd)
        finally:
            os.close(dfd)
        return status
    finally:
        os.unlink(tmp)


def decision(root, digest, product, action, reviewer, reason):
    w = worklist(root, digest)
    require(product in {p['id'] for p in w['products']}, 'Product not affected')
    require(action in DECISIONS, 'Invalid decision')
    require(0 < len(reviewer.strip()) <= 120 and 0 < len(reason.strip()) <= 2000, 'Reviewer and reason required')
    require(action != 'recommend-for-further-review' or w['completeEvidenceVerified'], 'Incomplete evidence')
    record = {'schema': 'hg-fagverk-source-editorial-decision-v1', 'journalSha256': digest,
              'candidateSha256': w['candidateSha256'], 'productId': product, 'decision': action,
              'reviewerId': reviewer.strip(), 'reason': reason.strip(), 'identityVerified': False,
              'publicationAllowed': False, 'independentApproval': False, 'canonicalWrites': 0}
    data = (json.dumps(record, sort_keys=True, ensure_ascii=False) + '\n').encode()
    key = acquire.sha(data)
    status = write_once(root, 'decision-' + key + '.json', data)
    return {'status': status, 'decisionSha256': key, 'productId': product, 'publicationAllowed': False}


def html(w):
    parts = ['<!doctype html><html lang="nb"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
             '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">',
             '<title>Fagverk · Kildeavvik</title><style>body{background:#121719;color:#edf4f3;font:16px/1.6 system-ui;max-width:860px;margin:auto;padding:20px}article{background:#1c2528;border:1px solid #38474a;border-radius:12px;padding:16px;margin:16px 0}pre{white-space:pre-wrap;overflow-wrap:anywhere}small{overflow-wrap:anywhere;display:block;color:#a7b6b9}summary{cursor:pointer}h2{font-size:19px}</style>',
             '<h1>Fagverk · Kildeavvik</h1><p>Lokal arbeidsliste. Ingen publisering, ingen autentisering. Registrer separate vurderinger med kommandolinjen.</p>',
             '<p>Berørte produkter: ' + str(len(w['products'])) + ' · komplett arkiv verifisert: ' + ('ja' if w['completeEvidenceVerified'] else 'nei') + '</p>',
             '<small>Journal: ' + escape(w['journalSha256']) + '</small>']
    for p in w['products']:
        item = p['content']
        title = item.get('heading') or item.get('term') or item.get('question') or p['id']
        parts.append('<article><small>' + escape(p['kind'] + ' · ' + p['id']) + '</small><h2>' + escape(title) + '</h2><ul>')
        for s in p['sources']:
            parts.append('<li>' + escape(s['id'] + ' · ' + s['status'] + ' · ' + ', '.join(s['claimIds'])) + '</li>')
        parts.append('</ul><details><summary>Se produktinnhold</summary><pre>' + escape(json.dumps(item, ensure_ascii=False, indent=2)) + '</pre></details></article>')
    return ''.join(parts) + '</html>'


def main():
    p = argparse.ArgumentParser()
    p.add_argument('root', type=Path)
    p.add_argument('journal')
    sub = p.add_subparsers(dest='op', required=True)
    sub.add_parser('worklist')
    sub.add_parser('panel')
    d = sub.add_parser('decision')
    for field in ('product', 'action', 'reviewer', 'reason'):
        d.add_argument(field)
    a = p.parse_args()
    if a.op == 'decision':
        result = decision(a.root, a.journal, a.product, a.action, a.reviewer, a.reason)
    else:
        w = worklist(a.root, a.journal)
        if a.op == 'panel':
            filename = 'editorial-' + a.journal + '.html'
            result = {'status': write_once(a.root, filename, html(w).encode()), 'file': filename, 'publicationAllowed': False}
        else:
            result = w
    print(json.dumps(result, ensure_ascii=False))


if __name__ == '__main__':
    main()
