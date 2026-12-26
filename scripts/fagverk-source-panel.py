#!/usr/bin/env python3
"""Export a verified V66 register snapshot as an offline panel; import explicit decisions."""
import argparse
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('register', ROOT / 'scripts/register-fagverk-source-editorial.py')
reg = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reg)
TEMPLATE = ROOT / 'tools/fagverk-source-editorial-panel.html'


def export_panel(root, head):
    snapshot = reg.summary(root, head)
    # No executable HTML can be introduced through a JSON script data block.
    data = json.dumps(snapshot, ensure_ascii=True, separators=(',', ':')).replace('<', '\\u003c').replace('>', '\\u003e').replace('&', '\\u0026')
    template = TEMPLATE.read_text(encoding='utf-8')
    reg.require(template.count('__REGISTER_SNAPSHOT__') == 1, 'Invalid template')
    body = template.replace('__REGISTER_SNAPSHOT__', data).encode()
    filename = 'source-panel-' + head + '-' + reg.acquire.sha(body) + '.html'
    status = reg.editorial.write_once(root, filename, body)
    return {'status': status, 'file': filename, 'head': head, 'publicationAllowed': False}


def import_decision(root, head, file):
    data = reg.store.read_private(file)
    reg.require(len(data) <= 65536, 'Decision too large')
    packet = json.loads(data)
    reg.require(isinstance(packet, dict) and set(packet) == {'schema', 'expectedHead', 'payload'} and packet['schema'] == 'hg-fagverk-source-panel-decision-v1', 'Invalid decision file')
    reg.require(packet['expectedHead'] == head, 'Stale exported register')
    payload = packet['payload']
    reg.require(isinstance(payload, dict) and payload.get('type') == 'decision', 'Only product decisions allowed')
    return reg.mutate(root, payload, head)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('root', type=Path)
    parser.add_argument('head')
    subs = parser.add_subparsers(dest='operation', required=True)
    subs.add_parser('export')
    sub = subs.add_parser('import')
    sub.add_argument('file', type=Path)
    a = parser.parse_args()
    result = export_panel(a.root, a.head) if a.operation == 'export' else import_decision(a.root, a.head, a.file)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == '__main__':
    main()
