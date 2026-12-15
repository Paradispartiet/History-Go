# Fagverk V57 – videreimport uten tap av nettbaserte vurderinger

V54 og V55 har bestått den faktiske PostgreSQL-systemtesten. Ordinær
Python-CI må fortsatt godkjenne format, lint og typer. V57 retter
registrerte Ruff-feil og åpner for nye append-only mottaksarkiver også
etter første online-vurdering. Offline vurderingshistorikk fryses etter
cutover; mottakskjeden kan fortsatt vokse. Hver online-hendelse beholder
sitt originale snapshot-anker; lesing kontrollerer at ankersekvensene
ikke går bakover og at alle hendelser kan anvendes på siste arbeidsliste.

Testen bruker en syntetisk ny revisjon av faktisk AHA-pakke (17+17
produktforekomster), ikke 17 nye faktapåstander. Den skal kontrollere
ny import, bevaring av tre tidligere vurderinger, ny vurdering etter
import, og totalt fire vurderinger etter gjenlesing. Ingen produksjons-
aktivering. Automatisk jobbkobling, backup av online-kjeden og live JWT
gjenstår. V56s klientgren samordnes etter denne pakken.
