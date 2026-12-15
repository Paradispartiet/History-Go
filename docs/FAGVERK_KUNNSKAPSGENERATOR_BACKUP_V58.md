# Privat gjenoppretting av kunnskapsredaksjonen

Denne avhengige pakken lar sluttkontrollene for #8069 fortsette.
Operatørverktøyet eksporterer alle snapshots, online-vurderinger og
originale tidsstempler under samme transaksjonslås. Backup er privat,
opprettes med 0600, kan ikke overskrives og har egen SHA-256-digest.
Lagre digest separat i betrodd lagring. En digest alene er ikke signatur
eller kryptering. Bruk kryptert privat lagring; aldri GitHub Pages,
offentlig repo eller CI-artifakt for reelle vurderingsdata.

Fra backend med Node 24 og operatørens databaseforbindelse:

    python -m app.domains.fagverk_backup export /absolute/private/backup.json
    python -m app.domains.fagverk_backup restore /absolute/private/backup.json EXPECTED_DIGEST /absolute/repo

Restore krever tomme, forhåndsopprettede V53/V55-tabeller i et separat
gjenopprettingsmiljø. Rekonstruerer og kontrollerer hver snapshot via
V52-motoren, verifiserer historikk, online-kjede og identisk arbeidsliste.
Ved feil rulles hele databaseoperasjonen tilbake. Ingen automatisk
sletting, ingen produksjonsendring. CI sletter kun syntetiske data i
den eksplisitt navngitte disposable editorial_test-databasen.

Gjenopprettingstesten skal bevare tre snapshots og to online-hendelser
samt de to opprinnelige offline-vurderingene. Automatisk backupplan,
separat lagringsmål og live-aktivering gjenstår. Ikke aktiver skriving
før sluttkontroll og gjenoppretting er verifisert.
