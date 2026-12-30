# AHA Venner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement task-by-task. Steps use checkbox syntax.

**Goal:** One AHA-owned friend relation with safe Møtes navigation, eligible friend meeting proposals and separate self-declared presence filter.

**Architecture:** Existing AHA relation/RLS/chat remains canonical. History Go opens existing AHA friend management and later reads a minimal participant-scoped server projection to public HG profile IDs only. Existing invite and visibility consent boundaries remain authoritative.

**Tech Stack:** Existing static AHA/History Go JS, Supabase Postgres Auth/RLS, FastAPI SQLAlchemy, current Chromium/WebKit tests.

**Spec:** docs/superpowers/specs/2026-12-30-aha-venner-design.md

## Global constraints
- No duplicate friendship storage; no automatic friendship on meet acceptance; no public social graph/feed/rank, no location inference or GPS.
- No exposure of private auth identifiers, contact information, chat contents, visit history.
- No pilot expansion or production DB access changes as part of first slice. No real account mutations by assistant.
- Existing route consent, blocks, reports, moderation, rate/delivery/feature gates remain required.
- Isolation and test-first. Continue if CI waits; final head and production parity.

## Review focus
- Backend unavailable: AHA navigation remains a clearly separate authenticated service, no fake list.
- Pending/contact/declined/removed friendships and block/revoked consent cannot enter friend filter.
- Auth UUID spoofing, wrong account and duplicate friendship pair never leak data.
- Stale friend/consent/block changes after list retrieval fail closed on invite action.
- No location sharing unless temporary explicit place status remains valid; no new location data.

### Task 1: AHA friend management in Møtes
Files: js/social/HGSocialMeetUI.js, js/app.js (cache tag), tests/hg-social-meet-aha-private-chat.test.js.
- [ ] Add JSDOM failing test: button appears in Møtes, opens exact embedded URL without meetInviteId or place ID, closes to same status tab, works if encounter backend unavailable, no existing chat button for pending.
- [ ] Run test against unchanged baseline; expected missing button.
- [ ] Implement existing iframe layer helper reuse, two distinct actions. No SDK, request, or database change.
- [ ] Run test and social UI suite; verify actual Chromium with synthetic data. Verify public AHA source and ordinary unauthenticated route, never claim two-account live success.
- [ ] Commit isolated exact scope; CI and deployment, verify before notify.

### Task 2: participant-scoped eligible friend lookup
Files: backend/app/domains/social_meet/discovery_models.py, discovery_repository.py, discovery_service.py, existing routes/social_meet_discovery.py and tests/test_social_meet_discovery_*; separately reviewed narrow AHA SQL adapter only if required.
- [ ] Verify actual source contracts and role permissions. Decide minimally privileged read projection with explicit requester auth from request; only server-side mapping from accepted friend rows to discoverable HG public profileId. No broad grant to friend tables.
- [ ] Test three synthetic users + source=friend accepted vs pending vs contacts and both block directions, moderation, revoked consent, invalid UUID, duplicate pair, feature disabled.
- [ ] Implement separate explicit mode (friend-only), no general discovery ordering or cross-surface changes. Treat missing DB projection as unavailable, never fallback to unrelated candidates.
- [ ] Test invite request repeats existing server transactional consent/target/block eligibility and friendship condition before send. Avoid DDL on production; test isolated rollback. Inspect execution plans, adversarial tests, current Supabase advisories.
- [ ] Merge after AHA/History Go tests and required native gates.

### Task 3: optional friends-only place view
Files: current HGSpotmeetingUI.js, HGSocialMeetFastApiClient.ts, backend discovery service/model/repo and tests, generated dist only after source.
- [ ] Add explicit "Venner" choice using friend eligibility; separate "Venner her og nå" only combines accepted friend with already active, unexpired self-declared place visibility.
- [ ] Test hidden/expired/disconnected/blocked/no-consent; no location or auth identifier transmission; ordinary Møtes behavior unchanged.
- [ ] Browser synthetic Chromium/iPad WebKit, two-account bounded pilot; real user performs any actual invite. All gates green/public parity before declaring live.
