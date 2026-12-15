# Avviklingspulje 1 — oppgavespesifikke sted-workflows

K4, oppfølging av #7672 og #7670. **Klargjort kandidat, ikke godkjent avvikling.** Ikke merge før portene nedenfor er dokumentert. Historiske workflow-filer bevares i Git-historikken ved base 0f1e046ac8b591eb998d4bcad98ad50e3bf2017c.

| Kandidat for fjerning | Merget produksjons-PR |
|---|---|
| `.github/workflows/vega-scene-v1-integration.yml` | #6704 |
| `.github/workflows/vestre-gravlund-v1-integration.yml` | #6703 |
| `.github/workflows/vigelandmuseet-v1-integration.yml` | #6696 |
| `.github/workflows/vika-kino-v1-integration.yml` | #6695 |
| `.github/workflows/vikingtidsmuseet-v1-integration.yml` | #6692 |
| `.github/workflows/villa-furulund-v1-integration.yml` | #6691 |
| `.github/workflows/villa-grande-v1-integration.yml` | #6686 |
| `.github/workflows/villa-romsli-generated-integration.yml` | #6674 |

## Evidens
- Alle åtte opprinnelige PR-er er merget til main. Branch-heads samsvarte med de mergede PR-enes head-SHA ved kontrollrunde 2.
- De åtte opprinnelige grenene rapporterte null queued og in_progress ved kontrollrunde 2. Dette er ikke fullstendig per-workflow status på alle refs og alle ikke-terminale statuser.
- Filnavnsøk ga ingen treff for de åtte workflowene. Begrenset negativ evidens, ikke bevis på fravær av avhengigheter.
- Kun de åtte oppgavespesifikke workflow-filene foreslås fjernet. Ingen sted-, quiz-, bilde-, kilde-, test- eller scriptfiler endres.
- Aker Brygge, Oslo tinghus og Fotogalleriet er uttrykkelig utelatt på grunn av registrerte uavsluttede kjøringer.

## Mergeporter
- [ ] Bekreft full per-workflow kjøringsstatus inklusive manuell dispatch og alle ikke-terminale statuser. Ikke avbryt aktive skriveoperasjoner.
- [ ] Kontroller workflow_run, workflow_call, policyreferanser og eventuell aktiv oppfølging.
- [ ] Bekreft at eksisterende permanente domene- og integritetskontroller dekker nødvendig sluttkontroll; historiske engangsjobber er ikke en erstatning for disse.
- [ ] Bekreft gjeldende required checks og branch protection/rulesets, samt sluttkontroller på endelig head.
- [ ] Samordne med #7670 uten å nullstille CI unødvendig; oppdater kun ved nødvendig endring eller konflikt.
- [ ] Merge, bekreft redusert permanent filinventar og mål køeffekten separat.

Ingen arbeidsgrener slettes. Ingen manuell duplikat-CI. Fremtidige stedspuljer skal bruke eksisterende gjenbrukbar produksjonsprosess fremfor en ny permanent workflow per sted.
