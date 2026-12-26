#!/usr/bin/env python3
"""Acquire only the five fixed public NIST pages; never activate candidates."""
import argparse
import base64
import hashlib
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import unicodedata
from urllib.request import Request, build_opener, HTTPRedirectHandler

ROOT = Path(__file__).resolve().parents[1]
PLAN = ROOT / 'reports/fagverk/kunnskapsgenerator-maleusikkerhet-source-plan.json'
BASE = 'https://www.nist.gov/pml/nist-technical-note-1297/'
URLS = {
    'nist-tn1297-2': BASE + 'nist-tn-1297-2-classification-components-uncertainty',
    'nist-tn1297-4': BASE + 'nist-tn-1297-4-type-b-evaluation-standard-uncertainty',
    'nist-tn1297-6': BASE + 'nist-tn-1297-6-expanded-uncertainty',
    'nist-tn1297-d1': BASE + 'nist-tn-1297-appendix-d1-terminology',
    'nist-tn1297-7': BASE + 'nist-tn-1297-7-reporting-uncertainty',
}
LIMIT = 2 * 1024 * 1024


def require(ok, message):
    if not ok:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def normalize(text):
    return ' '.join(unicodedata.normalize('NFKC', text).split())


class TextParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style', 'template'):
            self.skip += 1
        elif tag in ('p', 'li', 'div', 'h1', 'h2', 'h3', 'br'):
            self.parts.append(' ')

    def handle_endtag(self, tag):
        if tag in ('script', 'style', 'template'):
            self.skip = max(0, self.skip - 1)
        elif tag in ('p', 'li', 'div', 'h1', 'h2', 'h3'):
            self.parts.append(' ')

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError('Source redirected: manual reconciliation required')


def fetch_source(url):
    require(url in URLS.values(), 'URL not allowed')
    opener = build_opener(NoRedirect())
    with opener.open(Request(url, headers={'User-Agent': 'History-Go-Source-Review/1.0', 'Accept': 'text/html', 'Accept-Encoding': 'identity'}), timeout=20) as response:
        require(response.status == 200 and response.geturl() == url, 'Unexpected source response')
        require(response.headers.get_content_type() == 'text/html', 'Unexpected content type')
        require(response.headers.get('Content-Encoding', 'identity') == 'identity', 'Unexpected encoding')
        data = response.read(LIMIT + 1)
    require(0 < len(data) <= LIMIT, 'Invalid source size')
    return data


def build_evidence(candidate_bytes, plan, documents):
    candidate = json.loads(candidate_bytes)
    require(candidate['publicationAllowed'] is False and candidate['runtimeAllowed'] is False, 'Review-only candidate required')
    require(plan['schema'] == 'hg-fagverk-source-anchor-plan-v1' and plan['publicationAllowed'] is False, 'Invalid plan')
    require(len(plan['sources']) == len(URLS) and {s['id']: s['url'] for s in plan['sources']} == URLS, 'Source plan changed')
    require(len(candidate['sources']) == len(URLS) and {s['id']: s['url'] for s in candidate['sources']} == URLS, 'Candidate source scope changed')
    require(set(documents) == set(URLS), 'Incomplete source membership')
    claims = {c['id']: set(c['sourceIds']) for c in candidate['claims']}
    require(len(claims) == len(candidate['claims']), 'Duplicate claim')
    expected = {(c, s) for c, sources in claims.items() for s in sources}
    actual = set()
    records = []
    for sid, url in URLS.items():
        raw = documents[sid]
        require(isinstance(raw, bytes) and 0 < len(raw) <= LIMIT, 'Invalid source bytes')
        parser = TextParser()
        parser.feed(raw.decode('utf-8', errors='strict'))
        parser.close()
        content = normalize(''.join(parser.parts))
        anchors = []
        for a in [a for a in plan['anchors'] if a['sourceId'] == sid]:
            anchor = normalize(a['anchor'])
            require(5 <= len(anchor) <= 160 and bool(a['locator']), 'Invalid anchor')
            # All matches are retained, not falsely claimed to be unique.
            offsets = [m.start() for m in re.finditer(re.escape(anchor), content)]
            require(0 < len(offsets) <= 20, 'Missing or excessive anchor matches: ' + sid + ' ' + a['locator'])
            require(a['claimIds'] and len(set(a['claimIds'])) == len(a['claimIds']), 'Invalid anchor claims')
            for claim in a['claimIds']:
                pair = (claim, sid)
                require(pair in expected and pair not in actual, 'Invalid or duplicate claim-source binding')
                actual.add(pair)
            anchors.append({'locatorDeclared': a['locator'], 'anchor': anchor, 'claimIds': a['claimIds'], 'normalizedTextOffsets': offsets})
        require(anchors, 'No source anchors')
        records.append({'id': sid, 'url': url, 'bytes': len(raw), 'sha256': sha(raw), 'rawBase64': base64.b64encode(raw).decode('ascii'), 'normalizedTextSha256': sha(content.encode('utf-8')), 'anchors': anchors})
    require(actual == expected and all(a['sourceId'] in URLS for a in plan['anchors']), 'Missing claim-source binding')
    return {'schema': 'hg-fagverk-source-evidence-v1', 'candidateSha256': sha(candidate_bytes), 'sources': records, 'counts': {'sources': len(records), 'claims': len(claims), 'claimSourceBindings': len(actual)}, 'sourceBytesReacquired': True, 'locatorSemanticallyVerified': False, 'independentApproval': False, 'registerImportAllowed': False, 'publicationAllowed': False, 'runtimeAllowed': False, 'canonicalWrites': 0}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    plan = json.loads(PLAN.read_text(encoding='utf-8'))
    candidate = ROOT / 'reports/fagverk/kunnskapsgenerator-maleusikkerhet-candidate.json'
    require(plan['candidate'] == str(candidate.relative_to(ROOT)), 'Unexpected candidate path')
    output = args.output
    require(output.is_absolute() and not output.parent.resolve().is_relative_to(ROOT), 'External output required')
    require(output.parent.stat().st_mode & 0o077 == 0, 'Private output directory required')
    docs = {sid: fetch_source(url) for sid, url in URLS.items()}
    evidence = build_evidence(candidate.read_bytes(), plan, docs)
    data = (json.dumps(evidence, ensure_ascii=False, separators=(',', ':')) + '\n').encode('utf-8')
    fd = os.open(output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        with os.fdopen(fd, 'wb') as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
    except Exception:
        output.unlink(missing_ok=True)
        raise
    print(json.dumps({'sha256': sha(data), 'counts': evidence['counts'], 'publicationAllowed': False}))


if __name__ == '__main__':
    main()
