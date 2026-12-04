# Fagverk – konsolideringskandidat, pulje 2

K4. Bevar eksisterende eierworkflows og jobbnøkler. Node 24, read-only permissions, manual dispatch og stale-run cancellation beholdes. Alle gamle filutløsere og kommandoer er statisk dekket. Ingen faglige scripts, testfiler eller data fjernes.

- Psykologi: 8 → 1 workflows; 154 → 123 direkte Node-kommandolinjer (ikke total runtime).
- Vitenskap: 2 → 1 workflows; 72 → 54 direkte Node-kommandolinjer (ikke total runtime).
- Film og TV – kapittel 8: 2 → 1 workflows; 10 → 10 direkte Node-kommandolinjer (ikke total runtime).

Psykologi beholder to-pass materialisering, rapportskriving og clean-tree gate; manglende metode/statistikk og readiness-kommandoer legges til før clean-tree. Topic articles-workflow beholdes separat fordi egen materialisering og testrekkefølge krever særskilt vurdering. Vitenskap beholder bash-feildiagnostikk og betinget helhetsreview; legacy-equivalence beholdes. Film/TV kun kapittel 8 kildebrief + fulltekst; øvrige materialiseringskjeder, forskjellige Node-versjoner og særskilte kilde-/teoriporter beholdes. Samlet fagkontroll kan bli bredere på smale endringer.

## Mergeporter

- [ ] Avhengighets- og required-check-verifisering, inkludert workflow_run og jobbkontekster.
- [ ] Faktisk kontrollkjøring på siste head, negativ test og kontroll av deterministiske filer. Statisk dekning er ikke runtime-paritet.
- [ ] Samordne med #7670 og #7679 uten å nullstille deres CI uten grunn.
- [ ] Mål jobbantall, kjøretid og faktisk kapasitetsbesparelse etter merge.

Maskinlesbar evidens: `docs/fagverk-consolidation-v2.json`.
