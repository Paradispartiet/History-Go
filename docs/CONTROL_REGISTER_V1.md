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
Maskinlesbar [kandidatoversikt](control-workflow-inventory-v2-candidate.json) er avledet fra fire låste Git-snapshots (main, #7698, #7703, #7679), med eksakte blob-SHA-er for hver oppføring. 324 → 273 workflow-filer, 53 foreslått fjernet, 2 lagt til, 29 endret. Ingen filkollisjoner mellom de tre kandidatsluttheads på workflow-nivå. Dette er en projeksjon, ikke en sammensatt main-tree eller bekreftelse av branch protection. Inventarets base er oppdatert 2026-12-06 til `7f96e0af7eb14ca75386cc9eba650dbd84f97456`; de tre kildesporene forblir historiske med opprinnelig base angitt i `source_refs.original_projection_main`. Finn Fauna-workflowens nye blob er bevart. Antall og fjerningssett er uendret; final-head-validering gjenstår.

Avviklingssporet #7694/#7696/#7698 har seks vellykkede PR-runs (routing og dokumentasjon). 17 fjerningskandidater og 11 grenlåser. En full paginert queued-snapshot viste 419 unike runs uten treff på de 28 filnavnene; en separat pending-snapshot viste fem, ingen treff. In-progress-endepunktet ga skiftende øyeblikkstall (92 og 0), derfor ikke attestert fri for aktive kjøringer. Ingen aktive writer-kjøringer stoppet. Gjenbruk på historiske refs, downstream-avhengigheter og effektive required contexts må fortsatt avklares før merge. Ikke bruk en grønn rutingsaudit som bevis for full funksjonell paritet.

Oppdater faktisk register etter integrering; behold v1-baseline som historikk. Ingen nye workflow-filer, ingen ekstra CI-jobb.
