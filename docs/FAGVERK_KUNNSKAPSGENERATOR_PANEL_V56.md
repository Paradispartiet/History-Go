# Fagverk V56 – nettleserkobling

Den separate genererte siden tools/fagverk-knowledge-review-online.html
bruker den eksisterende History Go/AHA-kontosesjonen. Ingen nye passordfelt,
ingen tokens i URL, ingen manuell vurderer-ID, ingen lokal eksport av
private online-arbeidslister. Bearer-token sendes bare til eksisterende
FastAPI-host over HTTPS. Serveren avgjør adminrettigheter. Avvisning,
kontoendring og sidebytte tømmer arbeidslisten. Utdatert vurdering krever
oppdatering. Lokal V51 beholdes med sin offline CSP. Den genererte siden
kontrolleres mot malen i CI.

WebKit 1024 og 390 testes med kontrollert API og testkonto; dette er ikke
live JWT eller produksjonstest. V55 må først bestå separat PostgreSQL-test.
Neste arbeid: online-backup og sikker videreimport fra AHA etter første
online-vurdering. Skriving må fortsatt være deaktivert i produksjon frem
til begge deler er verifisert. Ingen produksjonsendring i denne PR.
