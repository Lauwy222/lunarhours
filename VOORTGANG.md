# LUNARHRS - voortgang en overdracht

Laatst bijgewerkt: 2026-12-09 (Europe/Amsterdam).

## Actuele opdracht en hervatpunt

Bouw de MVP volgens Urenregistratie_AI_bouwspecificatie_v1.1. Gebruiker heeft opnieuw gevraagd door te gaan en beperkte service-role grants expliciet goedgekeurd. `npm run check` en de bijgewerkte SQL-suite zijn geslaagd. Draft-PR https://github.com/Lauwy222/lunarhours/pull/1 staat open, branch `codex/mvp-validation`, commit `5f3a1f480f6883ad0bcd3046419e1bf94e30987f`. Eerstvolgende actie: GitHub Actions run 48415559476 controleren en eventuele CI/Auth-integratiefouten herstellen. Productieconfiguratie en visuele acceptatie staan nog open.

## Huidige stand

- React/TypeScript/Vite-basis, responsive Nederlandse schermen, login/reset/MFA, ureninvoer/wijziging/verwijdering, teamdashboard, CSV, maandgewichten, voorraad en adminbeheer geschreven.
- SQL staat in supabase/migrations; alle zeven tabellen hebben RLS, beperkte grants, live rol/status/MFA-checks. Atomaire overlapcontrole, audit en transactionele voorraad-RPC met idempotentie/tegenboekingen aanwezig.
- Supabase-migraties toegepast op bevestigd project tgtxmuhrpdbsiimcphro (EU): 20261208230007_lunarhrs_core, 20261208230226_restrict_default_trigger, 20261209132327_account_service_grants en 20261209132834_trim_entry_whitespace. Lokale bestandsnamen zijn afgestemd.
- Edge Function manage-users v1 gedeployd. Valideert token via getUser/getClaims, actuele adminstatus en AAL2 voordat service-role client wordt gebruikt. verify_jwt=false op gateway omdat de functie zelf authenticatie afhandelt.
- Geen productieaccounts aangemaakt. Bij eerste inspectie waren er geen Auth-accounts of bestaande tabellen.
- Dependencies en package-lock.json aanwezig, inclusief Linux native optional packages. Volledige `npm run check` geslaagd: typecheck, lint, 28 unit tests en productiebuild. Buildlog: .tmp/final-check.log. Routes worden apart geladen, grootste chunk 284 kB. Pure datamodellen/paginering gescheiden van SDK-imports om hangende unit tests te voorkomen.
- Repository bevat bij hervatting commit a7aa7db (Initialize LUNARHRS app and backend); main volgt origin/main en was schoon. Dit is geobserveerd, niet in de vorige bouwstappen zelf gecommit.
- Code via GitHub API op draft-branch gepubliceerd, PR #1. Lokale .git is niet gewijzigd: lokaal main/a7aa7db met werkboomwijzigingen correspondeert met remote PR; niet blind opnieuw publiceren of lokale veranderingen overschrijven. Niet gemerged.

## Verificatie tot nu toe

- tests/database.sql op Supabase uitgevoerd in een transactie met rollback: PASS voor RLS, MFA, deactivatie, eigenaarmanipulatie, overlap, tijdgrenzen, audit, voorraadtekorten, retries, tegenboekingen en grants.
- Databasechecks gebruiken gesimuleerde JWT-claims onder echte PostgreSQL-rollen. Dit vervangt GEEN acceptatietest met echte Auth-sessies/JWT's of gelijktijdige verbindingen.
- Supabase security advisor na aanvullende hardening: geen bevindingen.
- tests/core.test.ts: 28 tests geslaagd voor rekenen, DST, CSV, paginering en publieke configuratie. tests/auth.integration.mjs toegevoegd voor echte lokale JWT/TOTP en concurrency; nog NIET uitgevoerd. CI ingericht met verse wegwerpstack; SQL-tests weigeren nu bestaande profielen.
- Bijgewerkte tests/database.sql op 9 december opnieuw geslaagd met rollback, inclusief beperkte service-role grants en whitespacevalidatie. Eerdere herhaling was geblokkeerd door verlopen bevestiging en later usage-limit in approval review; na hervatting werkte dezelfde toegestane tool weer. Service-role SELECT en UPDATE naam/status ook apart geverifieerd; UPDATE rol en anon SELECT blijven geblokkeerd.
- Nog niet geverifieerd: werkende uitnodigingsmail/reset via SMTP, echte MFA-flow, mobiele/desktop UI, concurrency met twee verbindingen, herstel van backups, Cloudflare-publicatie.

## Besluiten en configuratie

- Bron volledig gelezen: libfile_9891ceedc6708191959e2fcd4b99a066. Nieuw aangeleverde kopie libfile_5792fb30260c819186be93ec9d0b721f opnieuw volledig gelezen; inhoud dezelfde v1.1 (213 regels, 32126 bytes).
- Gebruiker bevestigde expliciet dat project contact@lunarcustoms.com gebruikt mag worden en dat schema/beveiliging daarin mogen worden geinstalleerd.
- Cloudflare Worker: lunarhours. Domein: hrs.lunarcustoms.com. Root /. Deploy: npx wrangler deploy. Wrangler-config bouwt vooraf met npm run build.
- Frontend gebruikt uitsluitend publieke URL/publishable key; .env.local is genegeerd. Geen geheimen opnemen in Git of dit log.
- Openbare signup moet uit, wachtwoordminimum 12, exacte redirects, TOTP en productiegeschikte SMTP moeten nog op remote Auth-config worden gecontroleerd/ingesteld.
- Eerste admin handmatig bootstrappen via beveiligde Supabase-beheeromgeving na toestemming voor accountaanmaak.
- Geen betaalde infrastructuur activeren, geen echte teamgegevens voor tests.

## Omgeving en blokkades

- Node 24.11.0, npm 11.18.0, Python 3.12. Docker-binary aanwezig; daemon was niet bereikbaar.
- Shell had geen DNS-toegang tot npm. Dependencies zijn uit bestaande lokale npm-cache voorbereid; tijdelijke hulpmiddelen onder .tmp (genegeerd). package-lock gebruikt reguliere registry-URL's en integriteitshashes.
- rg ontbreekt; zoek zo nodig met Get-ChildItem/Select-String.
- Supabase CLI aanwezig via lokale npm-cache. SUPABASE_TELEMETRY_DISABLED=1 voorkomt ongeautoriseerde schrijfactie buiten workspace. CLI gebruiken met --help voor actuele opdrachten.
- Browsercontrole gestopt: in-app browserroute ontbreekt; computer-use blokkeert Windows-browser wegens ontbrekende URL-policyhandhaving. Geen alternatieve automatisering proberen. Visuele/mobiele controle niet uitgevoerd.
- Docker-daemon niet bereikbaar; npm audit faalt lokaal op registry-DNS. Beide controles naar CI verplaatst, uitslag nog onbekend. README.md en docs/ACCEPTATIE.md bevatten inrichting en open productiepunten.

## Chronologisch log

- 2026-12-08: notulistenrol vastgelegd in AGENTS.md en eerste voortgangslog gemaakt.
- 2026-12-08/09: specificatie gelezen, backend ontworpen/toegepast, SQL-tests met rollback geslaagd, security advisor schoon, Edge Function gedeployd, alle MVP-schermen en rekenhelpers geschreven.
- 2026-12-09: hervat, nieuwe kopie specificatie gecontroleerd, aanwezige commit/dependencies vastgesteld en volledige checks gestart.
- 2026-12-09: gebruiker keurde beperkte backendrechten expliciet goed; migratie toegepast en privileges gecontroleerd. Whitespace-only omschrijvingen ook server-side geblokkeerd. Lokale Supabase-config, Auth-integratietests en beheer-/acceptatiedocumentatie toegevoegd. Routes worden afzonderlijk geladen; code geformatteerd. Geen productieaccounts gemaakt of frontenddeployment bevestigd.
- 2026-12-09 avond: finale buildlog gecontroleerd: alle checks geslaagd. Bijgewerkte SQL-suite succesvol opnieuw uitgevoerd met rollback. Security advisor na alle vier migraties leeg. Remote main nog a7aa7db, lokale wijzigingen nog niet gecommit; nu draft-publicatie voorbereiden. Geen oude processen veronderstellen actief.
- 2026-12-09 avond: 41 tree-elementen via GitHub op codex/mvp-validation gezet (commit 5f3a1f4), draft-PR #1 aangemaakt; CI run 48415559476 gestart. Geheimen/.env.local/.tmp niet gepubliceerd. Laatste logaanvulling voorlopig alleen lokaal, meenemen in volgende checkpointcommit.
- CI eerste resultaat: npm ci en volledige codecheck slagen op Linux; audit faalt op React Router 7.18.1 (2 high runtime-afhankelijkheden; inclusief dev 16 bevindingen). Router 7.18.7 is beschikbaar volgens npm-audit en upstream release. Lokale registry-DNS nog geblokkeerd. Tijdelijke read-only CI-workflow dependency-refresh.yml genereert bijgewerkte lockfile en volledige audit voor review; geen automatische commits/merges. Deze tijdelijke workflow na ophalen verwijderen. Databasejob nog bezig.
- CI database: verse stack/migraties en SQL-suite geslaagd. Echte Auth-test vond `email_provider_disabled`: CLI koppelt auth.email.enable_signup aan de gehele emailprovider. Gecorrigeerd naar true; globale auth.enable_signup blijft false. Opnieuw testen moet zowel wachtwoordlogin als geblokkeerde signup bevestigen. CI timeouts/concurrency toegevoegd.
- Dependency-refresh eerste run geslaagd: Router-fix verwijdert runtimebevindingen; resterend Vite high en Vitest/typescript-eslint moderate. Ook deze directe dependencies gericht bijwerken naar door npm-audit aangegeven versies 8.4.2 / 4.1.12 / 8.75.0. CI audit uitgebreid naar developmentdependencies. Auth-configfix staat remote in 33687c3c; vervolgtest run 48416334462.
- Dependency-refresh tweede run 48416522439 geslaagd: volledige npm audit meldt 0 kwetsbaarheden. Officieel gegenereerde lockfile uit CI overgenomen; package.json exact daarop afgestemd. Tijdelijke workflow verwijderd. Nieuwe dependencyset nog opnieuw bouwen/testen in PR-CI; lokaal node_modules bevat oude versies wegens registry-DNS. SQL-suite uitgebreid met maandoverschrijdende tegenboeking voor inactief oorspronkelijk teamlid. CI draait voortaan op PR en main-push, niet dubbel op feature-push.

Werk dit bestand na elke betekenisvolle stap bij. Noteer concrete uitslagen en eerstvolgende acties, zonder ongeteste onderdelen als afgerond te presenteren.
