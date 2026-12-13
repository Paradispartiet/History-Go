# Overgang til AHA som faglig hovedkilde

**Status: endelig arbeidsruting for generelt Dikotomiatlas aktivert etter V17-produksjonsbevis.** Andre felles fagdata følger egne porter. Ingen sletting, runtime-endring eller omgåelse av eksisterende CI. Se sluttbeviset nedenfor; tidligere statusavsnitt er historikk.

Det generelle Dikotomiatlaset og akademiets felles språkfaglige metode skal ha én redigerbar hovedkilde i [AHA-EchoNet](https://github.com/EchoNetAHA/AHA-EchoNet), med [Skrivekunstakademiet](https://echonetaha.github.io/AHA-EchoNet/skrivekunstakademiet.html) som inngang. History Gos stedbundne språkdata, historiske påstander, quiz, Knowledge, stedsproduksjon og fagspesifikke runtime-kontrakter forblir i History Go. Andre akademier omfattes ikke.

Dikotomiatlasets kilde-PR #7801 er fortsatt utkast, head 2643d94f7ba9a13e8e02c68ef57fe7a0200c982b. AHA V4 #1358 er merget og bevarer 24 oppdaterte kildefiler. Bevar hele kildegrenen; ikke lukk eller slett før gjenstående originaler, kandidater og eventuelle nyere commits er avklart. Nye generelle atlasendringer forberedes i AHA, ikke som parallelle utgaver.

## Aktiveringsport

- Samordnet AHA-main med V3.3, V4, V5, V6.1 og siste kontrollerte tidslinjeversjon, obligatorisk CI og verifisert produksjonsvisning.
- Kontroller siste kildehead, relevante åpne PR-er, filhashes, ID-integritet og uimporterte endringer.
- Samordne utviklingsoppgavene til AHA. Dokumenter AHA-commit for avledede distribusjonskopier. Ingen automatisk synkronisering.
- Endre status til aktiv først etter dokumentert port. Behold eksisterende drift, kildegrener og alle obligatoriske repo-gates.

## Arbeidsruting og endelig overføring

Når dokumentasjons-PR-en er integrert, rutes nye felles fagoppgaver til AHA. Aktiveringsporten gjelder fortsatt endelig kildeeierskap, distribusjon og eventuell utfasing. AHA #1362 samler godkjente V38–V40-snapshots. AHA-testgodkjenning for siste head gjenstår. Stedbundet språkinnhold og øvrige akademier berøres ikke.

## Endelig atlasoverføring – 13. desember 2026

**Aktiv arbeidsruting:** AHA er redigerbar hovedkilde for generelt Dikotomiatlas. Ordinær History Go-import ble avsluttet ved pulje 113. V17 er teknisk sluttpakke (1434 artikler, 1299 spørsmål); redaksjonell utkaststatus og behov for individuell fulltekstkontroll består.

- [AHA #1418](https://github.com/EchoNetAHA/AHA-EchoNet/pull/1418), squash-commit `e2f16e8df96d267b545307d7520db4fba168c6ab`: 5/5 før merge, 6/6 etter merge, inkludert [Pages](https://github.com/EchoNetAHA/AHA-EchoNet/actions/runs/49112291250).
- Uavhengig produksjonskontroll 10/10: [V17](https://github.com/EchoNetAHA/AHA-EchoNet/actions/runs/49112331286) og [nyere main e0bccdf](https://github.com/EchoNetAHA/AHA-EchoNet/actions/runs/49116372871). Begge verifiserer aktiv V17 preview.json med SHA-256 `62651fad4db055a3ce0c393e4a6e66f5843a61d98cf947cbff665c1f3c83193e`.
- [History Go #7801](https://github.com/Paradispartiet/History-Go/pull/7801), avstemt head `1eef1835975c2852ad2fba39f505403dae64a9d7`. Sju senere kildeoriginaler (117–123; 78 artikler og 78 spørsmål) bevart byteidentisk, uten aktivering, i [separat AHA-arkiv](https://github.com/EchoNetAHA/AHA-EchoNet/commit/5aa98a83d03cf15fde631543ccc6dd6a4d82231e), gren `archive/atlas-history-go-117-123-v17-closeout`. Ingen ny ordinær import eller V18.
- Sluttbevis i begge repoer: [AHA](https://github.com/EchoNetAHA/AHA-EchoNet/pull/1418#issuecomment-7673745498), [History Go](https://github.com/Paradispartiet/History-Go/pull/7801#issuecomment-7673746110).

Nye generelle atlaspuljer skal ikke produseres i History Go. Behold eksisterende kildegren, historikk, stedbundne språkdata, Knowledge, quiz og øvrige akademier. Ingen sletting, automatisk synkronisering eller endring i runtime. Ingen aktiv atlasautomatisering ble funnet ved sluttkontroll; stopp av eventuelle separate samtaletråder er ikke verifisert. Arkivmaterialet krever egen redaksjonell og ID-avstemming før eventuell fremtidig aktivering. Denne aktiveringen gjelder generelt Dikotomiatlas, ikke en blanket-godkjenning av andre felles fagdata.
