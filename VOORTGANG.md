# LUNARHRS - voortgang en overdracht

Laatst bijgewerkt: 2026-12-11 (Europe/Amsterdam).

## Actuele opdracht en hervatpunt

11 december · #4 / PR #29. Via de lokale Worker met een andere publieke Supabase-URL blokkeerde Chromium het inlogverzoek door het vaste productiedomein in de CSP. De preview-dry-run alleen ontdekte dit niet. De build genereert nu `dist/_headers` uit de gevalideerde configuratie. Na de correctie bereikte het verzoek de gesimuleerde Auth-server. Een tweede domein bleef geblokkeerd. Ook mobiel en desktop slaagden, evenals `npm run check` (35 tests). CI toetst de verpakte CSP. Run 48833223785 slaagde voor frontend en database, maar GitHub waarschuwde over drie verouderde Node 20-acties. Beide jobs gebruiken nu Node 24-compatibele acties. Volgende stap: de volledige CI en externe Workers Build op de nieuwe commit volgen.

11 december · #4 / PR #29. Wrangler 4.172.1 vastgelegd in de lockfile. De previewcheck in `.github/workflows/ci.yml` begint direct na `npm ci` en gebruikt testconfiguratie. Lokaal slaagden een schone previewbuild, de productie-dry-run, `npm run check` (33 tests), de audit en de databaseherstelproef. `vite.config.ts` bundelt de gedeelde Supabase-client apart. De grootste JS-bundel is nu 454 kB. Chromium controleerde login, beveiligde deep link en herstelformulier op 1280 en 390 px via de lokale Worker. De SQL-suite vereist een lege database en stopte op de bestaande lokale testprofielen. De GitHub-databasejob gebruikt een verse stack. Epic #25 omvat alle 24 overige open issues. Volgende stap: beide GitHub-jobs en de externe Workers Build op de gepushte commit controleren. Voor de vier eerdere mislukte branchbuilds geeft GitHub alleen het build-ID. De Cloudflare-logregel is bij de gebruiker opgevraagd.

11 december · #4 / PR #29. Een oud urenformulier kon een zojuist gecorrigeerd werkmoment wissen. Bij wijzigen en verwijderen toetst src/data/changeTimeEntry.ts nu de versie die het formulier heeft geladen. Chromium met twee tabbladen: eerst de fout gereproduceerd, daarna verouderde wijziging en verwijdering geweigerd. Verwijderen na herladen slaagde. De integratiesuite controleert bovendien de auditregels. npm run check geslaagd met 33 unit-tests. Volgende stap: onafhankelijke review en hosted productieacceptatie.

11 december · #4 / PR #29. Twee lokale AAL2-beheerders reproduceerden een verloren wijziging bij maandafspraken. src/data/monthlyWeights.ts toetst de geladen updated_at in dezelfde UPDATE en herkent ook een gelijktijdige eerste INSERT. Chromium bevestigde beide conflicten: de tweede invoer bleef zichtbaar, de eerdere opslag bleef intact, laden en bewust opnieuw opslaan werkte. De drie geslaagde schrijfacties leverden precies drie auditregels op. npm run check (33 unit-tests) geslaagd. Regressietest voor twee gelijktijdige updates in tests/auth.integration.mjs toegevoegd. Volgende stap: CI op deze commit en onafhankelijke review.

11 december · #4 / PR #29. In Chromium gereproduceerd: na HTTP 429 op de herstelmail meldt het inlogscherm ten onrechte dezelfde uitkomst als bij een aangenomen aanvraag. Hersteld in src/auth/pages.tsx en src/auth/passwordRecovery.ts. npm run check geslaagd met 33 unit-tests. In mobiel Chromium zijn via de echte client gesimuleerde 429-, 503-, 404- en 200-antwoorden gecontroleerd. De reacties bij succes en een onbekend account blijven gelijk. Volgende stap: branch-CI en onafhankelijke review; hosted SMTP-acceptatie staat nog open.

Cloudsessie · #4 op branch `test/4-local-recovery`. De SQL-controles, lokale Chromium-controles en het herstel naar een aparte database zijn uitgevoerd. Auth-records, MFA-factor, uren, voorraad en 16 policies kwamen overeen. Een beheerder exporteerde na echte TOTP-inschrijving in Chromium 1.001 unieke registraties met de juiste totale duur. Script en CI-stap voor herhaling na de Auth-tests toegevoegd. PR #27 bevat de uitnodigingsfix, PR #28 de persoonlijke Auth-instellingen. Volgende stap: onafhankelijke review, hosted SMTP/redirects en backupacceptatie controleren in de afgesproken omgeving.

Nieuwe opdracht 10 december: rolwissels admin/temlid in platform (gebruiker bevestigt twee rollen), eten/drinken met camerascan en productherkenning, eigen naam en profielfoto. Implementatie bezig; nieuwe migratie roles_and_food_barcodes aangemaakt. Plan: beveiligde RPCs/audit en private avataropslag, barcode/product UI en eigen profiel, tests in wegwerp-CI, daarna migratie en deployment. Nog geen nieuwe schemawijzigingen toegepast.


Bouw de MVP volgens Urenregistratie_AI_bouwspecificatie_v1.1 en houd dit log blijvend bij. De MVP staat op https://hrs.lunarcustoms.com. PR #1 is gemerged in main: f93c0b194012b69111464524cf7e3b5b985a7b88. GitHub CI run 48535555928 is volledig groen: https://github.com/Lauwy222/lunarhours/actions/runs/48535555928.

Eerstvolgende actie: gebruiker laat publieke Supabase-signup uitschakelen; daarna openbare Auth-settings opnieuw controleren. Op 10 december gaf GET /auth/v1/settings disable_signup=false, email=true en anonymous_users=false. De Supabase-connector kan hosted Auth-configuratie niet wijzigen. Gebruiker is gevraagd signup uit te zetten en de emailprovider aan te laten. Vervolgens eigenaar laten inloggen/MFA inschrijven en hosted redirects/SMTP en handmatige acceptatie afronden. Deployment is bewezen; volledige productieacceptatie nog niet.

## Deployment en configuratie

- Cloudflare-account [opzoeken via Cloudflare-accountlijst]; bestaande Worker lunarhours, script-tag [opzoeken via Worker-metadata].
- Bestaande GitHub Builds-koppeling Lauwy222/lunarhours, main, root /, deploy npx wrangler deploy behouden. Wrangler voert npm run build uit; apart Build command blijft leeg.
- Publieke VITE_SUPABASE_URL/VITE_SUPABASE_PUBLISHABLE_KEY en NODE_VERSION=24 ingesteld voor productie en previews. Geen geheime frontendvariabelen.
- Build [succesvolle productiebuild van 10 december] succesvol voor mergecommit f93c0b1. Node 24.24.0, Wrangler 4.172.1, npm clean-install, 0 auditbevindingen, productiebuild en upload geslaagd.
- Actieve Worker-versie [versie van de gecontroleerde productiebuild] (100% verkeer), deployment [deployment van 10 december 12:28]; 10 december 12:28 Amsterdam. Custom domain hrs.lunarcustoms.com staat enabled en verwijst naar lunarhours.
- HTTP-controle: /, /login, /auth/callback en /reset-password geven 200 met de app-HTML. CSP, no-store, DENY en nosniff effectief aanwezig. Productie-JS bevat de juiste publieke Supabase-configuratie.
- Cloudflare voegt een inline JavaScript Detection-script aan HTML toe. De strikte CSP laat geen inline scripts toe; de eigen app gebruikt externe modules. Geen zonebrede instellingen gewijzigd; browsercontrole blijft open.
- De build van 10 december gebruikte Wrangler via npx. PR #29 legt dezelfde versie project-lokaal vast.

## Afgerond en gecontroleerd

- React/TypeScript/Vite, Nederlandse responsive schermen: login/reset/MFA, eigen uren, klant/intern/prive, teamdashboard/CSV, maandgewichten/verdeling, voorraad en adminbeheer.
- SQL: zeven RLS-tabellen, live rol/status/MFA-checks, kolomgrants, overlapconstraint, audit, transactionele voorraad-RPC met idempotentie/eenmalige tegenboeking.
- Supabase project (identificatie via het Supabase-dashboard) (EU, het bevestigde Lunar Customs-project) expliciet bevestigd. Migraties: 20261208230007_lunarhrs_core, 20261208230226_restrict_default_trigger, 20261209132327_account_service_grants, 20261209132834_trim_entry_whitespace.
- Expliciet toegestane service_role SELECT op profiles en uitsluitend UPDATE display_name/is_active toegepast; UPDATE role en anon SELECT blijven geblokkeerd.
- Edge Function manage-users v1 gedeployd. Valideert getUser/getClaims, live actieve adminrol en AAL2 voordat service-role client ontstaat. Gateway verify_jwt=false; functie verzorgt verificatie.
- 28 unit tests, typecheck, lint en productiebuild geslaagd. tests/database.sql geslaagd in hosted rollback voordat er accounts waren en in verse CI-stack: RLS/MFA/deactivatie/overlap/audit/grants/voorraad. Latere tegenboeking telt bij oorspronkelijke maand en oorspronkelijke inactieve persoon.
- 6 echte Auth/JWT/TOTP-tests in wegwerp-CI-stack geslaagd: signup/anoniem geblokkeerd, memberisolatie/rolmanipulatie, AAL1 versus AAL2, gelijktijdige overlap, laatste voorraaditem/retries/tegenboeking en deactivatie met oud JWT. Nooit tegen hosted productie uitvoeren.
- Supabase security advisor na vier migraties: geen bevindingen (9 december). Volledige npm audit inclusief dev: 0 kwetsbaarheden op laatste CI.
- Eerste beheerder het bevestigde eigenaarsaccount, UUID [uitsluitend opzoeken in beveiligd accountbeheer]: display_name Laurens van der Drift, role admin, is_active true, email bevestigd. Gerichte UPDATE en aparte vervolgcontrole. Op 10 december nog 0 geverifieerde TOTP-factoren. Nieuwe profielen standaard inactief member.

## Nog open

- Hosted signup uitschakelen; minimum 12 tekens, exacte productie-redirects, TOTP en SMTP controleren. Lokale config verandert hosted instellingen niet.
- Eigenaar logt in en stelt MFA in. Wachtwoorden, resetcodes of TOTP-geheimen niet opvragen/opnemen.
- Uitnodigings-/resetmail echt afleveren; volledige manage-users-flow, browserformulier/toetsenbord/mobiel, praktijk-CSV >1000 rijen en backupherstel.
- Browsercontrole geblokkeerd: in-app browserroute ontbreekt; Windows computer-use stopte wegens ontbrekende URL-policyhandhaving. Geen alternatieve browserautomatisering om deze beperking heen.
- Geen betaalde infrastructuur activeren en geen echte teamgegevens voor tests. Categorieen/gewichten, bewaarbeleid en herstelprocedure voor gebruik bevestigen.

## Werkboom en hervatten

- Remote main bevat de geteste code en merge. Lokale .git bleef main op a7aa7db6e9fd32d5e74e54ae871925f2da2563a5; werkboom bevat de gepubliceerde veranderingen. NIET blind resetten/overschrijven of alle veranderingen opnieuw publiceren. Lees remote head en git status.
- Dit checkpoint wijzigt uitsluitend README.md, docs/ACCEPTATIE.md en dit log; codebewijs blijft bovengenoemde groene mergecommit/run. Documentatiecommit kan automatisch een identieke Cloudflare-build starten.
- Lokaal node_modules bevat eerdere dependencyversies; nieuwe lockfile is op Linux CI getest. Na netwerkherstel npm ci voor lokale ontwikkeling. Shell-HTTP naar live domein en Supabase werkt inmiddels; eerdere npm-DNS/Dockerproblemen niet als opgelost aannemen.
- .tmp bevat genegeerde cachehulpmiddelen. Tijdelijke dependency-refresh workflow is verwijderd. Lokale .env.local bevat uitsluitend publieke configuratie.
- Supabase CLI 2.114.0 aanwezig via npm-cache; SUPABASE_TELEMETRY_DISABLED=1 gebruiken. Pad C:/Users/lauwy/AppData/Local/npm-cache/_npx/aa8e5c70f9d8d161/node_modules/@supabase/cli-windows-x64/bin/supabase.exe.
- Lokale auth.enable_signup=false; auth.email.enable_signup=true houdt bij deze CLI email/password login aan. Beide false blokkeerde login; echte CI-test bewijst nu login werkt en signup geblokkeerd blijft.
- tests/auth.integration.mjs weigert hosted URLs/bestaande profielen en vereist LUNARHRS_TEST_DISPOSABLE=1.

## Besluiten en compact log

- Bron volledig gelezen: libfile_9891ceedc6708191959e2fcd4b99a066; nieuwe kopie libfile_5792fb30260c819186be93ec9d0b721f identiek, 213 regels/32126 bytes.
- 8/9 december: notulist ingesteld, MVP/backend gebouwd, migraties/Edge Function toegepast, beperkte grants na toestemming, tests en beveiligingsverbeteringen.
- 9 december: PR #1. CI vond emailprovider-configfout en kwetsbare dependencies; hersteld. Codecommit 9636279 en latere documentatieheads groen.
- 10 december: gebruiker meldde accountaanmaak DONE. Exact account gepromoveerd/geactiveerd; nog geen MFA.
- 10 december: gebruiker koppelde Cloudflare en gaf opdracht verder te gaan. Buildconfig ingesteld, groene PR gemerged, succesvolle live deployment en HTTP-controles. Signup bleek nog ingeschakeld; gerichte handmatige actie gevraagd.

Werk dit bestand na elke betekenisvolle stap bij. Een log is geen toestemming: controleer werkelijke toestand en gebruikersopdracht bij hervatten.
