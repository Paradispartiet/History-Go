#!/usr/bin/env python3
"""Private transactional register of source journals and editorial revision events."""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import sqlite3
import stat

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('editorial', ROOT / 'scripts/review-fagverk-source-deviations.py')
editorial = importlib.util.module_from_spec(spec)
spec.loader.exec_module(editorial)
store, acquire = editorial.store, editorial.acquire
require = editorial.require
ZERO = '0' * 64


def canonical(x):
    return json.dumps(x, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode()


def digest(x):
    return acquire.sha(canonical(x))


def open_register(root, create=False):
    root = store.private_dir(root)
    path = root / 'source-editorial.sqlite'
    if create:
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        os.close(fd)
    info = path.lstat()
    require(stat.S_ISREG(info.st_mode) and info.st_uid == os.getuid() and not info.st_mode & 0o077 and info.st_nlink == 1, 'Private regular register required')
    db = sqlite3.connect(path, isolation_level=None, timeout=15)
    db.execute('PRAGMA synchronous=FULL')
    db.execute('PRAGMA trusted_schema=OFF')
    if create:
        db.execute('CREATE TABLE events(seq INTEGER PRIMARY KEY, previous TEXT NOT NULL, payload TEXT NOT NULL, digest TEXT UNIQUE NOT NULL)')
    return root, db


def validate_decision(w, p):
    require(set(p) == {'type', 'journal', 'product', 'action', 'reviewer', 'reason', 'expectedPrevious'}, 'Invalid decision fields')
    require(p['product'] in {i['id'] for i in w['products']}, 'Product not affected')
    require(p['action'] in editorial.DECISIONS, 'Invalid decision')
    require(all(isinstance(p[k], str) and 0 < len(p[k].strip()) <= limit and p[k] == p[k].strip() for k, limit in [('reviewer',120), ('reason',2000)]), 'Invalid reviewer or reason')
    require(p['action'] != 'recommend-for-further-review' or w['completeEvidenceVerified'], 'Incomplete evidence')


def inspect_events(root, db):
    head, journals, latest, events, requests = ZERO, {}, {}, [], {}
    for seq, previous, raw, key in db.execute('SELECT seq, previous, payload, digest FROM events ORDER BY seq'):
        payload = json.loads(raw)
        require(seq == len(events) + 1 and previous == head and canonical(payload).decode() == raw, 'Invalid event chain')
        require(key == digest({'seq': seq, 'previous': previous, 'payload': payload}), 'Event digest mismatch')
        request = digest(payload)
        require(request not in requests, 'Duplicate event')
        if payload['type'] == 'journal':
            require(set(payload) == {'type', 'journal'} and payload['journal'] not in journals, 'Invalid journal event')
            journals[payload['journal']] = editorial.worklist(root, payload['journal'])
        elif payload['type'] == 'decision':
            require(payload['journal'] in journals, 'Unregistered journal')
            validate_decision(journals[payload['journal']], payload)
            pair = (payload['journal'], payload['product'])
            require(payload['expectedPrevious'] == latest.get(pair, {}).get('digest', ZERO), 'Stale decision history')
            latest[pair] = {'digest': key, 'payload': payload, 'seq': seq}
        else:
            raise ValueError('Unknown event')
        head = key
        events.append({'seq': seq, 'digest': key, 'previous': previous, 'payload': payload})
        requests[request] = key
    return head, journals, latest, events, requests


def mutate(root, payload, expected_head):
    root, db = open_register(root)
    try:
        db.execute('BEGIN IMMEDIATE')
        head, journals, latest, events, requests = inspect_events(root, db)
        require(head == expected_head, 'Register head changed')
        request = digest(payload)
        if request in requests:
            db.commit()
            return {'status': 'already-recorded', 'eventDigest': requests[request], 'head': head, 'publicationAllowed': False}
        if payload['type'] == 'journal':
            require(set(payload) == {'type','journal'}, 'Invalid journal event')
            editorial.worklist(root, payload['journal'])
        elif payload['type'] == 'decision':
            require(payload['journal'] in journals, 'Unregistered journal')
            validate_decision(journals[payload['journal']], payload)
            require(payload['expectedPrevious'] == latest.get((payload['journal'], payload['product']), {}).get('digest', ZERO), 'Stale product decision')
        else:
            raise ValueError('Unknown event')
        seq = len(events) + 1
        key = digest({'seq': seq, 'previous': head, 'payload': payload})
        db.execute('INSERT INTO events VALUES(?,?,?,?)', (seq, head, canonical(payload).decode(), key))
        db.commit()
        return {'status': 'recorded', 'eventDigest': key, 'head': key, 'publicationAllowed': False}
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def summary(root, expected_head):
    root, db = open_register(root)
    try:
        db.execute('BEGIN')
        head, journals, latest, events, requests = inspect_events(root, db)
        require(head == expected_head, 'Register head changed')
        worklists = []
        for key, w in journals.items():
            products = []
            for item in w['products']:
                last = latest.get((key,item['id']))
                products.append({**item, 'reviewStatus': last['payload']['action'] if last else 'pending',
                                 'latestDecision': last, 'expectedPrevious': last['digest'] if last else ZERO})
            worklists.append({**w, 'products': products})
        return {'schema':'hg-fagverk-source-editorial-register-v1', 'head':head, 'journals':worklists,
                'events':events, 'counts':{'journals':len(journals),'events':len(events),'products':sum(len(w['products']) for w in worklists),
                'pending':sum(i['reviewStatus']=='pending' for w in worklists for i in w['products']),
                'decisions':sum(e['payload']['type']=='decision' for e in events)},
                'reviewerIdentityVerified':False,'publicationAllowed':False,'runtimeAllowed':False,'independentApproval':False,'canonicalWrites':0}
    finally:
        db.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('root', type=Path)
    sub = parser.add_subparsers(dest='op', required=True)
    sub.add_parser('init')
    show = sub.add_parser('inspect')
    show.add_argument('head')
    add = sub.add_parser('register')
    add.add_argument('head')
    add.add_argument('journal')
    dec = sub.add_parser('decision')
    for key in ('head','journal','product','action','reviewer','reason','expectedPrevious'):
        dec.add_argument(key)
    a = parser.parse_args()
    if a.op == 'init':
        _, db = open_register(a.root, create=True)
        db.close()
        result = {'head':ZERO,'publicationAllowed':False}
    elif a.op == 'inspect':
        result = summary(a.root,a.head)
    elif a.op == 'register':
        result = mutate(a.root,{'type':'journal','journal':a.journal},a.head)
    else:
        result = mutate(a.root,{'type':'decision','journal':a.journal,'product':a.product,'action':a.action,
                         'reviewer':a.reviewer.strip(),'reason':a.reason.strip(),'expectedPrevious':a.expectedPrevious},a.head)
    print(json.dumps(result,ensure_ascii=False))


if __name__ == '__main__':
    main()
