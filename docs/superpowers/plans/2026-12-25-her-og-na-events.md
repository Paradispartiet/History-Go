# Her og nå Implementation Plan
> Implementer test-først i isolert kandidat; behold eksisterende kvalitetsporter.
**Goal:** En kontekstavhengig inngang, ikke to.
**Architecture:** Utvid eksisterende area-portal med deterministisk sted/by-scope. Behold HGEvents som eneste kilde; portal-signalet styrer om gammelt Events-knapp må vises.
**Tech Stack:** Vanilla JS, HTML dialog, CSS, JSDOM/Chromium.
**Spec:** docs/superpowers/specs/2026-12-25-her-og-na-events-design.md
## Test-først
- [ ] Legg til atferdstest: Oslo/Criciúma/Lisboa/ukjent sted, standardvalg, stedsskift, by/dato/kategori, lokasjonssperrer, kun én footerinngang og Møtes.
- [ ] Vis rød test på eksisterende portal.
- [ ] Implementer city scope, lokal kalender og kildelenker i area-portal.js; HGEvents.isCurrent valgfri tidssone med Oslo som default.
- [ ] Implementer conditional Events-knapp i place-onsite-surface.js; reservemodus fortsatt to.
- [ ] Oppdater footerens rolle/versjon og kontraktbeskrivelse; behold uavhengige policyer.
- [ ] Kjør nye og eksisterende portal/footer-regresjoner; faktisk gjesteapp 390/820, eksakt presentasjon og null innsjekk, vedlikehold av kildedata.
- [ ] Verifiser fresh main, nøyaktige filer, PR, CI, Main og Pages.
