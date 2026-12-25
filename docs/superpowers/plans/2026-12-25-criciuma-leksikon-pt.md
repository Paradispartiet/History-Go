# Criciúma Leksikon Portuguese Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax.

**Goal:** Surface all 42 already-admitted Criciúma Leksikon articles in Brazilian Portuguese.
**Architecture:** Optional sidecar in the existing HG_I18N loader, exact canonical source equality plus a strict display-text path whitelist. Apply display views at the Leksikon article and place-popup rendering boundaries, never cache or classify translated text.
**Tech Stack:** JavaScript, existing HG_I18N, node:test, JSDOM, Playwright.
**Spec:** docs/superpowers/specs/2026-12-25-criciuma-leksikon-pt.md

## Constraints
- 42 exact owners only; no source mutation or change in city admission.
- 496 display fields; links, dates, IDs, metadata preserved.
- Unavailable or stale entry falls back completely; other language fallback unchanged.
- No systemic change, GPS, map or access adjustment.

## Review focus
Wrong owner, stale source or URL, forbidden path/empty values, changed numeric token, language switch preserving active tab and original canonical rendering.

## Tasks
- [x] Build verified source-bound sidecar from exact current-main runtime rows and private reviewed staging.
- [x] Test all 42 source rows and 496 paths, invalid path/source/key/number, cross-language and wrong owner. Run red before implementation.
- [x] Add optional loader and localizeLeksikon(article, placeId) display view; no mutation.
- [x] Test direct Leksikon and place popup about/more rendering, canonical classifications and source links, language round-trip. Run red, implement rendering-boundary integration and refresh.
- [x] Run focused and existing localization tests: 35/35; 42 owners × 2 actual local Chromium viewports (84/84), 496 display fields per viewport, eight additional visible source-link checks, zero page errors and unchanged physical locks.
- [ ] Final cache-busted visual regression and fresh-head CI; preserve existing gates, merge only when green, verify production separately.
