# Kontrollregister v1 — History Go (første operative adapter)

Følger COMMON_CONTROL_STANDARD_V1.md, AGENTS.md og eksisterende [CI_WORKFLOW_ROUTING.md](CI_WORKFLOW_ROUTING.md). Full filinventar: [control-workflow-inventory-v1.json](control-workflow-inventory-v1.json). Denne adapteren er en første kartlegging, ikke en erstatning for eksisterende gates eller et komplett required-check-register.

| ID | Eier/workflow | Faktisk kontroll | Risiko/utløser | Evidens |
|---|---|---|---|---|
| HG-ROUTE | ci-workflow-routing.yml | node scripts/audit-ci-workflow-routing.mjs | K4, workflow/routing-policy | routing-jobb |
| HG-DATA | data-checks.yml | scripts/check-people.sh, scripts/check-places.sh, scripts/run-place-regressions-v1.mjs; scope job ruter people/places/quiz/knowledge | K1–K4, berørte datakontrakter | domenejobber |
| HG-PREFLIGHT | place-production-read-first.yml | node scripts/place-production-rule-preflight.mjs check --base origin/<base> | K1–K4, Place-regler/data | Mandatory rule preflight |
| HG-TEXT | place-description-governance.yml | scripts/validate-place-description-production-v4_2_policy.mjs --changed (PR), --all (etter workflowens vilkår) | K1, Place-påstander og scope | Canonical 4.2 claim and scope gate |
| HG-OPEN | place-open-payloads.yml | npm run place-open:check; npm run test:place-open; øvrige workflow-steg | K1–K4, runtime/data | relevante jobber, appbevis |
| HG-CLOSE | place-production-closeout.yml | npm run place:verify; node scripts/verify-place-closeout-browser.mjs per berørt Place | K1–K4, fullprofil | desktop/mobile artifacts |
| HG-KNOW | knowledge-checks.yml | typecheck:web, knowledge:canonical:check, knowledge:legacy:check, test:knowledge-core, test:knowledge-browser, audit:knowledge | K2–K4, Knowledge-runtime | Knowledge UI, model and links |
| HG-MAIN | main-integrity.yml | audit-ci-workflow-routing, build:web:check, places:index:check, knowledge:canonical:check, Fagverk release manifest --check | etter merge, composed SHA | composition |
| HG-HYGIENE | repository-hygiene.yml | node scripts/audit-repository-hygiene-v1.mjs | rapporter/hygiene-kontrakt | audit |

## Bindende eksisterende ruting
Behold canonical ownership, eksisterende fan-out-budsjetter (16 full Place, 12 Utdanning, 16 Oslo Micro), og draft/ready-flyten for Civication og PlaceCard/By v1. Eksisterende .github/ci/place-production-routing-v2.json er aktiv; v1-registry er deprecated. Ikke bygg et konkurrerende rutingsystem. K0–K4 er planleggingsmetadata over eksisterende gates. V3, READ-FIRST, full faglig vurdering og fresh-main/final-head skal ikke svekkes.

## Neste migrasjonskandidater
- Inventer alle permanente og engangsworkflows med event, sideeffekt, required checks og eier; ikke slett basert på filnavn.
- Samordne enkeltsteders engangsbevis under eksisterende V2-routing når alle assertions, artefakter og check-kontrakter er bevart. Utvid eksisterende routing-audit, ikke opprett en ekstra CI-jobb.
- Gjennomgå om post-merge push og PR closed for samme SHA kan kjøre begge sekvensielt etter at første jobb er ferdig; concurrency alene garanterer ikke historisk deduplisering. Behold composed-state gate.
- Registrer faktisk køtid og runner-minutter før/etter, ikke bare filantall.
- Branch protection-endepunktet ga 403. Required check-identitet og organisasjonens eventuelle regler må bekreftes før migrasjon. Ingen YAML eller obligatorisk check er endret i denne puljen.

## Reconciled candidate ownership
HG-OSLO-BROWSER: placecard-oslo-browser.yml selects Aker Brygge/Tjuvholmen/Akerselva through scripts/placecard-oslo-browser-routing.mjs. Static checks on drafts and ready heads; full selected browser evidence on ready/manual only; independent per-site artifacts. Existing place-open and Rockefeller draft/ready guards retained. Original check context migration and composed inventory remain blockers. This section describes the candidate, not live main.

## Kandidatinventar – samlet integrering (pulje 26)
Maskinlesbar [kandidatoversikt](control-workflow-inventory-v2-candidate.json) er avledet fra fire låste Git-snapshots (main, #7698, #7703, #7679), med eksakte blob-SHA-er for hver oppføring. 324 → 273 workflow-filer, 53 foreslått fjernet, 2 lagt til, 29 endret. Ingen filkollisjoner mellom de tre kandidatsluttheads på workflow-nivå. Dette er en projeksjon, ikke en sammensatt main-tree eller bekreftelse av branch protection.

Avviklingssporet #7694/#7696/#7698 har seks vellykkede PR-runs (routing og dokumentasjon). 17 fjerningskandidater og 11 grenlåser. En full paginert queued-snapshot viste 419 unike runs uten treff på de 28 filnavnene; en separat pending-snapshot viste fem, ingen treff. In-progress-endepunktet ga skiftende øyeblikkstall (92 og 0), derfor ikke attestert fri for aktive kjøringer. Ingen aktive writer-kjøringer stoppet. Gjenbruk på historiske refs, downstream-avhengigheter og effektive required contexts må fortsatt avklares før merge. Ikke bruk en grønn rutingsaudit som bevis for full funksjonell paritet.

Oppdater faktisk register etter integrering; behold v1-baseline som historikk. Ingen nye workflow-filer, ingen ekstra CI-jobb.


## Fagverk – målt overlapp og migrasjonsport (V7, 8.12.2026)

Kartlagt på main `3200d4f`: Kunst, Media, Vitenskap, inventory, general engine og release feed. Direkte audit av inventory finnes i fem av disse seks workflows, general engine i fire, release manifest i fire; inventory-regresjon i fem og general-engine-regresjon i fire. Dette er statisk overlapp, ikke påstand om at alle kjører på hver PR. Domenegatene beholder egne unike kontroller. Musikk er en ytterligere kandidat.

På én faktisk produksjonshead `3459be822a1fa6e87895a01276096ae09d5b27e0` (#7342) ble 70 workflow-runs returnert, hvorav 10 med Fagverk i navnet. Følgende logger bekrefter at felleskontroller faktisk ble kjørt på samme head:

| Workflow | Jobb | Loggvarighet | Bekreftet |
|---|---|---:|---|
| Inventory | 146816457303 | 36,3 s | inventory audit + 8/8 test |
| General engine | 146816456004 | 85,5 s | inventory + engine audit og begge testsuiter; også unike browser/legacy-kontroller |
| Musikk | 146816461672 | 41,8 s | inventory + engine audit og begge testsuiter; egne musikkontroller |
| Release feed | 146816462436 | 53,8 s | release manifest, særskilt materialisering/artefakt |

Kilder: [inventory](https://github.com/Paradispartiet/History-Go/actions/runs/47872788899), [general](https://github.com/Paradispartiet/History-Go/actions/runs/47872788829), [Musikk](https://github.com/Paradispartiet/History-Go/actions/runs/47872789149), [release](https://github.com/Paradispartiet/History-Go/actions/runs/47872789669). Total 217,4 runner-loggsekunder, ikke køtid eller unngåelig tid. Ulike Node-miljøer og testrekkefølger må sammenlignes; release-feed materialiserer Natur og har særskilt post-merge-dispatch. Ikke flytt eller fjern disse portene uten bevis.

### Migrasjonsrekkefølge

1. Verifiser effektive branch protection/rulesets og downstream-avhengigheter; tidligere 403 og nåværende connector mangler leseendepunkt. Ingen kontekst fjernes før dette er avklart og migrasjon godkjent.
2. Bruk eksisterende registry-drevne Helse/Utdanning-modell som mønster, ikke en konkurrerende ruting. Dokumenter nøyaktig kontrakt, Node-versjon, input, triggere, output, og negative tester for hver delt kommando. En felles read-only runner kan kjøre felleskommandosett én gang per head, men ikke på bekostning av de enkelte domenegatene; eventuell erstatning av kontekster krever migrasjon.
3. Mål sammenlignbar flerfags-PR og enkeltfags-PR; antall faktisk startede runner-jobber, sum kjøretid, køtid og unike kontroller. Behold full kontroll ved ready/final head, manuell dispatch og særskilt release/notification. Ingen gjenbruk av grønn status på annen head. Test også feil, manglende forventet kontroll og avbrudd.
4. Inntil portmigrasjon er avklart, optimaliser hver eksisterende owner-jobb separat uten endring i statusidentiteter. V7-pilot: inventory sparse checkout (data/fag, data/fagverk, data/categories, scripts, tests, reports/fagverk, js + rotfiler). Alle eksisterende kommandoer og triggere beholdes. Baseline 36,3 s med 24,3 s initial fetch, 8/8 tester. CI og faktisk tid må bekreftes før merge.
