# Utdanningsuniverset – institusjonsmodell v0.1

Status: forslag til organisatorisk integrasjon, ikke aktiv runtime eller godkjente utdanninger.

## Eierskap

- Kategorikontrakten eier canonical fag-ID-er. Badge-registeret eier merkene.
- Fagmanifestet og Fagverket eier pensum, emner, fagkart, metoder, kapitler og status. Institusjonsregisteret refererer til disse; det kopierer ikke faginnhold.
- En overordnet institusjon per canonical fag. Universitet, akademi og skole er likeverdige rottyper; underinstitusjoner er valgfrie. Psykoakademiet er direkte rot for psykologi. Fotballskolen er et foreslått barn av Idrettsuniversitetet.
- Fagverket beholder eksisterende ruter, renderer, faglig progresjon og kildeeierskap. Institusjonsnavn er forslag med mindre de representerer eksisterende prosjekter.
- Eksisterende skoleprosjekter, bøker, spill og tester registreres først som kandidater. Før aktivering kartlegges konkret kilde, ressurs-ID, versjon, faktisk faglig dekning, tilgang og integrasjonskontrakt. Ingen flytting, kopiering eller endring av eksterne repos i denne puljen.
- Utdanninger skal referere til eksisterende pensum og emne-ID-er, og bruke flervalgstester og trinnvis intern sertifisering. Stedsbesøk, samlermerker og yrkeskvalifikasjoner er ikke det samme som bestått utdanning. Ingen offentlig akkreditering eller klinisk autorisasjon påstås.

## Produksjonsrekkefølge

1. Avstem registerets 19 røtter mot alle canonical fagregistre. Bekreft unike identiteter og gyldige foreldre.
2. Inventer eksisterende prosjekter med presise kilde- og ressursreferanser, først Fotballskolen og Psykoakademiet; deretter Kunstakademiet, Smykkeverkstedet, Skrivekunstakademiet og filmproduksjon.
3. Kartlegg faglig overlapp mot Fagverket. Behold én eier per fagressurs; dokumenter hull og eksisterende vurderingsformer.
4. Definer utdanningsløp som referanser til fagressurser og eksisterende quizkontrakter, med læringsmål, forkunnskaper, tester og kriterier for bestått.
5. Integrer et institusjonslag i eksisterende fagverksportal og fagvisning; ingen nye parallelle fagsidemotorer. Avklar navigasjon og visuell integrasjon før aktivering.
6. Integrer studentprofil og progresjon via eksisterende progresjonskontrakt, deretter praktiske aktiviteter i Civication. Skill simulert kompetanse fra reelle yrkesrettigheter.
7. Kontroller mobil og desktop, referanseintegritet, vurderingsregler, tilgang og regresjon før publisering.

## Kontrollplan for denne puljen

K1: inaktivt register og dokumentasjon, ingen runtime-endring. Statisk avstemming mot kategori-, badge-, manifest-, portal- og statusregisteret; valider unike røtter og barn, ressursreferanser og inaktiv status. Kjørbar Node-test og obligatoriske CI-porter kreves før merge. Senere aktivering klassifiseres separat. Navn og eksterne ressurskoblinger er ikke endelig godkjent.

Register: [institution_registry_v1.json](../data/education/institution_registry_v1.json).
