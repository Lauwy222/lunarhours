# LUNARHRS - voortgang en overdracht

Laatst bijgewerkt: 2026-12-10 (Europe/Amsterdam).

## Actuele opdracht en hervatpunt

Bouw de MVP volgens Urenregistratie_AI_bouwspecificatie_v1.1 en houd dit log blijvend bij. De eerste implementatie is gebouwd en technisch gecontroleerd. Draft-PR: https://github.com/Lauwy222/lunarhours/pull/1, branch codex/mvp-validation. Laatste geteste codecommit: 9636279425af546e76073fb15ba99fe68d85bd73. CI run 48416926905 is volledig groen: https://github.com/Lauwy222/lunarhours/actions/runs/48416926905.

Eerstvolgende concrete actie: hosted Auth/SMTP en Cloudflare-buildvariabelen laten instellen volgens README.md. Eerste beheerder lauwy222@hotmail.com bestaat en is actief als admin; op 10 december opnieuw gecontroleerd. MFA nog niet ingesteld (0 geverifieerde TOTP-factoren). Daarna preview/inloggen/MFA en handmatige acceptatie. Geen merge of frontenddeployment bevestigd; online bereikbaarheid niet vast te stellen via beschikbare webtool.

## Afgerond en gecontroleerd

- React/TypeScript/Vite, Nederlandse responsive schermen: login/reset/MFA, eigen uren, klant/intern/prive, teamdashboard/CSV, maandgewichten/verdeling, voorraad en adminbeheer.
- SQL: zeven RLS-tabellen, live rol/status/MFA-checks, kolomgrants, overlapconstraint, audit, transactionele voorraad-RPC met idempotentie/eenmalige tegenboeking.
- Supabase project tgtxmuhrpdbsiimcphro (EU, contact@lunarcustoms.com) expliciet door gebruiker bevestigd. Remote en lokale migratieversies: 20261208230007_lunarhrs_core, 20261208230226_restrict_default_trigger, 20261209132327_account_service_grants, 20261209132834_trim_entry_whitespace.
- Gebruiker gaf expliciet toestemming voor service_role SELECT op profiles en uitsluitend UPDATE van display_name/is_active. Toegepast; UPDATE role en anon SELECT blijven geblokkeerd.
- Edge Function manage-users v1 gedeployd. Valideert getUser/getClaims, live actieve adminrol en AAL2 voordat service-role client ontstaat. Gateway verify_jwt=false; functie verzorgt verificatie.
- Lokale typecheck/lint/28 unit tests/productiebuild geslaagd. Laatste code ook op Linux CI met npm ci, typecheck/lint, 28 unit tests en productiebuild geslaagd.
- tests/database.sql geslaagd op hosted project in rollback en in verse CI-stack: RLS, MFA, deactivatie, overlap, audit, grants, voorraad, retries, tegenboeking. Laatste CI bevat ook latere tegenboeking toegeschreven aan oorspronkelijke maand en inactief oorspronkelijk teamlid.
- tests/auth.integration.mjs: 6/6 geslaagd in wegwerp-CI-stack met ECHTE Auth/JWT/TOTP. Verifieert anonieme toegang en signup geblokkeerd, eigenaarschap/rolmanipulatie, AAL1 versus AAL2, gelijktijdige overlap, laatste voorraaditem/retries/tegenboeking en deactivatie met oud JWT. Teststack na afloop succesvol verwijderd.
- Supabase security advisor na alle vier migraties: geen bevindingen. Dit is geen bewijs dat alle hosted Auth/SMTP-instellingen goed staan.
- Volledige npm audit inclusief dev: 0 kwetsbaarheden op 9 december. Dependency-updates: react-router-dom 7.18.7, vite 8.4.2, vitest 4.1.12, typescript-eslint 8.75.0; transitive patches in lockfile. Officiele registry-URL's en integrity-hashes gecontroleerd; package.json matcht lockfile.

## Nog open / geblokkeerd

- Hosted Auth: publieke signup en anonymous uit, emailprovider/password login aan, minimum 12 tekens, exacte productie-redirects, TOTP en SMTP controleren. Lokale config verandert hosted instellingen niet.
- Eerste admin voltooid: lauwy222@hotmail.com, UUID b0c35f96-f6ea-4d25-b3e8-e8742c2b17b4, display_name Laurens van der Drift, role admin, is_active true, email bevestigd. Gerichte UPDATE gaf exact een rij terug; daarna opnieuw gelezen. MFA-inschrijving blijft open.
- Uitnodigings-/resetmail werkelijk afleveren, volledige manage-users-flow, browserformulier/toetsenbord/mobiele controle, praktijk-CSV >1000 rijen en backupherstel nog uitvoeren.
- Browsercontrole geblokkeerd: in-app browserroute ontbreekt; computer-use stopte Windows-browser wegens ontbrekende URL-policyhandhaving. Geen alternatieve browserautomatisering om deze beperking heen gebruiken. Geen visuele goedkeuring claimen.
- Cloudflare Worker lunarhours, domein hrs.lunarcustoms.com, root /, deploy npx wrangler deploy. wrangler.jsonc voert npm run build uit. Build variables VITE_SUPABASE_URL en VITE_SUPABASE_PUBLISHABLE_KEY instellen; zie README. Node 24. Live domein/SPA-routes/effectieve headers nog verifi�ren.
- Geen betaalde infrastructuur activeren en geen echte teamgegevens voor tests. Categorieen/gewichten, bewaarbeleid en herstelprocedure voor gebruik bevestigen.

## Werkboom, processen en hervatten

- Remote PR-code is via GitHub API gecommit/gepubliceerd. Lokale .git bleef main op a7aa7db6e9fd32d5e74e54ae871925f2da2563a5; werkboom bevat de gepubliceerde veranderingen. NIET blind resetten/overschrijven of alle veranderingen opnieuw op main publiceren. Controleer remote branch en git status.
- De laatste documentatiecheckpoint wijzigt uitsluitend README.md, docs/ACCEPTATIE.md en dit log; codebewijs blijft bovengenoemde groene commit/run.
- Lokaal node_modules bevat nog de eerdere dependencyversies; nieuwe versies zijn in CI getest. Na netwerkherstel npm ci uitvoeren voor lokale ontwikkeling. Geen actief lokaal proces nodig; oude sessie-ID's zijn vervallen.
- Shell-DNS naar npm ontbreekt en Docker-daemon is niet bereikbaar. Tijdelijke cachehulpmiddelen staan onder .tmp (genegeerd). Tijdelijke dependency-refresh workflow gebruikt om lockfile en audit in CI te genereren; workflow inmiddels verwijderd. Niet opnieuw toevoegen tenzij nodig.
- Supabase CLI 2.114.0 aanwezig via npm-cache; SUPABASE_TELEMETRY_DISABLED=1 gebruiken. Exact pad: C:/Users/lauwy/AppData/Local/npm-cache/_npx/aa8e5c70f9d8d161/node_modules/@supabase/cli-windows-x64/bin/supabase.exe.
- Lokale config: globale auth.enable_signup=false; auth.email.enable_signup=true houdt bij deze CLI de emailprovider/password login aan. Beide false blokkeerde login; echte CI-test bewijst nu login werkt en signup geblokkeerd blijft.
- .env.local is genegeerd en bevat uitsluitend publieke frontendconfig. Nooit geheimen opnemen in Git, logs of frontend. tests/auth.integration.mjs weigert hosted URL's/bestaande profielen en vereist LUNARHRS_TEST_DISPOSABLE=1.

## Besluiten en compact log

- Bron volledig gelezen: libfile_9891ceedc6708191959e2fcd4b99a066; nieuwe kopie libfile_5792fb30260c819186be93ec9d0b721f identiek, 213 regels/32126 bytes.
- 8 december: notulistenrol vastgelegd in AGENTS.md en eerste voortgangslog gemaakt.
- 8/9 december: MVP en backend gebouwd, migraties/Edge Function toegepast, oorspronkelijke SQL-tests geslaagd; geen productieaccounts.
- 9 december: beperkte backendgrants na expliciete toestemming toegepast; whitespace-only omschrijvingen server-side geblokkeerd; pure datamodellen/paginering afgesplitst; routes lazy geladen; bron geformatteerd; README/acceptatie/CI toegevoegd.
- 9 december avond: PR #1 gemaakt. CI vond emailprovider-configfout en kwetsbare dependencies. Beide hersteld; finale CI groen (28 unit + 6 Auth/concurrency tests + SQL + volledige audit). Eerdere approval-review usage-limit is opgelost na hervatting; SQL-herhaling via dezelfde toegestane tool geslaagd.

- 9 december: adminadres ontvangen en bestaan gecontroleerd; geen bestaand account. Geen Auth-aanmaakcapability beschikbaar, browserblokkade blijft. Adres en concrete handmatige vervolgstap vastgelegd; geen uitnodiging verstuurd.

- 10 december: gebruiker meldde accountaanmaak DONE. Exact account gecontroleerd en gericht gepromoveerd/geactiveerd; vervolgcontrole bevestigt admin/actief/email bevestigd, nog 0 verified TOTP. Laatste PR-checkpoint cd5c86127a25f2e03ffcd8010f81c483d99389ac heeft groene CI run 48418283867. Geen Cloudflare-beheertool of hosted Auth-configtool beschikbaar. Browserblokkade blijft. Publieke publishable key opnieuw geverifieerd; dashboardstappen aan gebruiker gegeven.

Werk dit bestand na elke betekenisvolle stap bij. Een log is geen toestemming: controleer werkelijke toestand en gebruikersopdracht bij hervatten.

