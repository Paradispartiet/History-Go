# Criciúma: CEDOC og MuZoo – kildeavgrensning, 29. desember 2026

**Ingen nye kartpunkter, fysisk besøksgodkjenning eller GPS-innsjekk.** Dokumentet gjelder to allerede registrerte steder og endrer bare kildebevisenes innhold og statusformat.

## CEDOC: motstridende interne stedsangivelser

Universitetets virtuelle utstilling *Do Arquivo às Ruas: Greves e Memórias Operárias* [PDF, side 18](https://www.unesc.net/portal/resources/official_documents/26065.pdf#page=18) angir «Campus Unesc – Bloco XX – Criciúma/SC». Dokumentets egne PDF-metadata angir opprettelse 5. juni 2025. Dokumentet ble hentet som PDF (8 612 352 byte, SHA-256 `6443d68f45f14bd4153ed0bafb6350a2ce997ec0db89eb6bd55dab63fa32ae8f`) og siden ble visuelt kontrollert. Datoen er dokumentets metadata, ikke et verifisert tidspunkt for eventuelt flyttevedtak.

[CEDOCs egen universitetsside](https://files.unesc.net/cedoc) og [universitetets katalog over organer og sektorer](https://files.unesc.net/portal/capa/index/220/) oppgir begge administrasjonsblokken, rom 5. Sidene ble hentet og kontrollert ved samme undersøkelse. Åpningstidene som oppgis der er forskjellige og kan derfor ikke behandles som en samlet verifisert tidsplan. [CONARQ-registeret](https://www.gov.br/conarq/pt-br/servicos-1/consulta-as-entidades-custodiadoras-de-acervos-arquivisticos-cadastradas/entidades-custodiadoras-no-estado-de-santa-catarina/centro-de-memoria-e-documentacao-cedoc-unesc) angir universitetets overordnede adresse, ikke et eksakt internt bygg eller rom.

I universitetets faktiske [campuskart 2020/1](https://www.unesc.net/portal/resources/files/786/unesc_mapa_salas_2020_1.pdf?5233154) er administrasjonsbygget merket 02, mens 07, 08 og 11 er merket XXIA, XXIB og XXIC, og 20 er oppført som et logistikkbygg. Kartet gir ikke belegg for at Bloco XX i utstillingen betyr administrasjonsbygget eller bygning 20. Tallene i kartforklaringen er heller ikke romnummer. Et tidligere kart fra 2017 bekrefter samme betegnelse for administrasjonsbygget, men ingen nåværende romgeometri.

**Konklusjon:** CEDOC er identifisert som institusjon, men de interne stedsangivelsene er ikke forent. Utstillingsdokumentet beviser ikke at institusjonen har flyttet. Det tidligere kartlagte administrasjonsbygget er en forskningsreferanse, ikke en verifisert plassering av selve arkivrommet, en ganginngang eller en besøkslokasjon. Det eksisterende kartpunktet forblir ugyldig.

## MuZoo: formatkontroll av et allerede stengt campussted

Campus-utgaven av zoologimuseet hadde den udefinerte statusverdien `private_candidate` i kildebeviset. Den erstattes med det eksisterende, gyldige statusformatet `candidate_sources_collected`, siden kildebevis allerede er samlet inn. Beslutningen `needs_geometry`, eksisterende koordinatverdier, `canBecomeVerified=false` og `physicalVisitDisabled=true` forblir uendret.

Campusstedet forblir stengt og har ingen aktiv Place-open-payload. Den separat godkjente digitale parkavdelingen endres ikke. Statusreparasjonen er ikke en åpning, et besøksbevis eller en ny koordinatgodkjenning.

## Kontroll

Den faktiske koordinatbeviskontrollen ble kjørt fra fersk hovedgren `4e7058962ffcb61adcdf00c77d15418e9e11baef` i en separat datakopi, med prosjektets opprinnelige audit og koordinatkontrakt. Utgangspunktet hadde 408 rader og fire avvik; kandidaten har 408 rader og tre allerede eksisterende Oslo-avvik. Alle 43 Criciúma-kildebevisrader er OK. Det eneste endrede auditresultatet er den over nevnte statusverdien for campus-MuZoo. CEDOC er fortsatt en avventende kildekandidat. Ingen Oslo-data, stedseiere, runtime-payloads, kartmarkører, adgangs-, radius- eller GPS-regler endres.

Kildene er lenket for etterprøvbarhet; dokumentbilder er ikke kopiert inn som prosjektillustrasjoner.
