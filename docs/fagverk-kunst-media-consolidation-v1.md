# Fagverk Kunst og Media — konsolideringskandidat

K4. To eksisterende complete-workflows overtar de seks fase-4-jobbene per domene. Ingen faglige scripts, data eller testfiler slettes. Node 22, opprinnelige owner-jobbnavn, read-only permissions og concurrency beholdes. Alle tidligere filutløsere er med, inkludert historiske workflow-paths. Alle tidligere audit- og syntaxkommandoer er bevart, identiske kommandoer deduplisert, og testargumenter forent i én node --test-invokasjon per domene. Full domenekontroll også ved et enkelt kapittel; dette er konservativt og kan øke arbeid ved smale endringer.

## kunst

7 → 1 workflows; 66 → 25 kommandolinjer ved samlet kjøring av alle tidligere workflows. Statisk kommando- og triggerdekning: PASS. Ikke et målt runtime-resultat.

## media

7 → 1 workflows; 71 → 27 kommandolinjer ved samlet kjøring av alle tidligere workflows. Statisk kommando- og triggerdekning: PASS. Ikke et målt runtime-resultat.

## Mergeporter

- [ ] Bekreft ingen nødvendige gamle jobbnøkkel-/workflow-avhengigheter og branch protection/rulesets.
- [ ] Kjør begge domeners faktiske kontroller og eksisterende rutingsaudit på endelig head, verifiser testglobber og negativ kontroll (feil i kapittel skal feile domenegate).
- [ ] Verifiser at felles tester ikke er avhengige av egen Node-prosess eller rekkefølge; statisk paritet er ikke funksjonell paritet.
- [ ] Oppdater nødvendig canonical dokumentasjon og samordne #7670 før merge. Ingen duplikat-dispatch.
- [ ] Mål faktisk jobbantall og runtime etter integrering. Ingen påstand om oppnådd købesparelse før måling.

Fullt maskinlesbart grunnlag: `docs/fagverk-kunst-media-consolidation-v1.json`.
