# AHA Venner – felles vennskap, Møtes og History Go

Godkjent av bruker 30.12.2026: AHA eier vennelisten og gjensidige forespørsler/blokkering. Møtes bruker vennskap til frivillige møteforslag, History Go til felles opplevelser. Vennskap alene gir aldri posisjon, aktivitet, adgang eller fri kontakt med fremmede. Bruker godkjente arkitekturen, ikke en utvidelse av den eksisterende pilotens tilgang.

## Eksisterende faktagrunnlag

AHA main cb80c72aaeaa9b20d883762f8e367351a283473e har allerede friend-chat.html, js/ahaFriendChat.js, supabase/friend-chat.sql og supabase/social-meet-direct-chat.sql. Direkte, lesende metadata på produksjonsprosjektet bekreftet public.aha_friend_requests, aha_friend_handles, aha_friend_blocks og aha_friend_messages med RLS, privat rapport-/kvote-/meet-link-skjema og serververifisert chat-RPC. Ingen brukerrader lest. Ordinært accepted/source=friend er gjensidig vennskap. accepted/source=social_meet er kun møtekontakt. 12/dag kvote, frivillig brukernavn, blokkering, fjerning og separate meldinger er etablert. Ingen nye vennskapstabeller eller migrering av gamle brukere.

History Go har eksisterende private chat-iframe etter akseptert/fullført servereid møte. Discovery bruker offentlig profil-ID, ikke auth-UUID. hg_profiles.user_id finnes privat; dedikert history_go_backend har SELECT for hg_profiles, men ingen bred AHA-vennetabellgrant. Ikke gi backend fri lesetilgang til alle vennskap.

## Avgrensede trinn

1. Møtes får knappen Venner i AHA, som åpner eksisterende friend-chat.html?embed=1 (ingen møte-ID, identitet, GPS, besøk eller plassparameter). Brukeren bruker eksisterende AHA Auth og RLS. Tilbake lukker iframe og bevarer møteoversikt. Møtes utilgjengelig skal ikke feilaktig skjule den uavhengige AHA-funksjonen. Eksisterende private møtechat og demo-/sikkerhetsporter uendret.
2. AHA eier relasjonslesing. En egen, eksplisitt «Venner» inngang i Møtes kan vise bare gjensidig aksepterte source=friend, begge nåværende opted-in og discoverable i Møtes, ikke blokkerte/rapporterte/suspenderte, på samme canonical preset/context-baserte invitemotor. Serveren må mappe privat auth UUID til HG-public profileId uten å eksponere auth UUID. Bruk av vennskap er et brukerinitiert separat filter, ikke skjult sosial graf-rangering. Bruk aldri source=social_meet eller pending som vennskap. Ingen endring av generell discovery eller rollout.
3. «Venner her og nå» er kun et frivillig filter på allerede separat samtykket selvdeklarert, midlertidig stedsstatus. Ingen ny GPS, nærhet, siste sett, besøkshistorikk eller automatisk deling. Hver person kan skjule status, blokkere og trekke samtykke med umiddelbar virkning. Ingen nye brukerdata eller faktiske møteforslag under test; isolerte tre kontoer og rollback. Normal eksisterende AHA chat-gate og rapport/moderering bevares.

Alternativer: en ny HG-vennetabell ville duplisere samtykke og bli en ekstra identitetskilde; en klient-side kobling av auth UUID til alle HG profiler ville bryte personverngrensene. Valgt: gjenbruk AHA-relasjon, private serveradaptere og eksisterende Møtes policy. K1 navigasjon først; K4 server/DB-adapter og live pilot testes isolert og gjennom eksisterende native kvalitetsporter før aktivering. Ikke endre tilgang, globale feature flags, gamle Notes eller andre systemer.
