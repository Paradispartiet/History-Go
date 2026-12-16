# Fagverk V55 – autorisert nettbasert vurderingsregister

Bygger på V53–54, som fortsatt må testgodkjennes før denne avhengige pakken.
V55 innfører POST /api/v1/fagverk/editorial/reviews med eksisterende
serververifisert adminidentitet. Klienten kan ikke oppgi vurderer-ID.
Begge aktiveringsflagg er av som standard. Skrivetilgang gis kun til
serverrollen, append-only, i privat skjema. Ingen publiseringsrett.

Online-historikken har en separat SHA-256-kjede forankret i importert
arkivdigest og siste lokale vurderingsdigest. Eksisterende V52-arkiver
endres ikke. Når første online-vurdering er skrevet, fryses nye offline
importer til en eksplisitt samordningsmekanisme finnes. Eksakt replay av
gjeldende import er fortsatt idempotent. Lesing inkluderer online-historikk
også når skriving deaktiveres. Import og vurdering serialiseres med
samme transaksjonslås. SQL er kun klargjort, ikke kjørt i produksjon.

CI bruker isolert PostgreSQL og testidentitet. Test av reell innlogging,
klientbro, backup av online-kjeden, videre AHA-import etter cutover og
produksjonsaktivering gjenstår. Ikke aktiver skriving i produksjon ennå.
