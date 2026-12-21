# V68 – autentisert kilderedaksjon (utviklingskandidat)

V68 gjenbruker History Gos eksisterende administratortilgang og backend. Nye endepunkter for arbeidsliste og individuelle vurderinger er avslått som standard. Serveren tildeler vurdereridentitet; klienten kan ikke velge en annen identitet.

SQL-filen er en separat, ikke-aktivert operatørpakke. Den private modellen består av én betrodd V66-registerkopi og en separat hendelseslogg. Den forventede SHA-256 for kopien må komme fra en uavhengig verifisert eksport. Nettleseren får ingen databaselegitimasjon eller råkilder.

Vurderinger knyttes til både gjeldende register-head og tidligere produkthendelse. Identisk ny innsending kan gjenkjennes. Ingen hendelse gir publisering eller uavhengig faglig godkjenning.

Dette er en utviklingskandidat, ikke et ferdig driftsoppsett. Operatørimport, gjenoppretting og forankring av nettbasert hendelseslogg, fullstendig PostgreSQL/API- og nettlesertest, og samordning med hovedgrenen må fullføres før aktivering. Ingen produksjonsinnstillinger eller database er endret.
