# LUNARHRS - voortgang en overdracht

Laatst bijgewerkt: 2026-12-11 (Europe/Amsterdam).

## Actuele opdracht en hervatpunt

11 december. De gebruiker wil het profiel openen via naam en foto en passkeys gebruiken. Supabase meldt passkeys actief en geeft hrs.lunarcustoms.com als RP ID. In src/components/Shell.tsx en src/styles.css is de losse link vervangen door de klikbare identiteit, ook mobiel. In src/data/client.ts, src/auth, src/main.tsx en src/routes/Profile.tsx staan de inlogknop en het toevoegen, hernoemen en verwijderen van eigen passkeys. Wachtwoord, herstel en de bestaande MFA-controle blijven gelden. Typecheck, lint en de 31 bestaande tests zijn geslaagd.

npm.cmd run check geslaagd met 35 tests, inclusief vier tests in tests/passkeys.test.ts. De afzonderlijke lokale DOM-proef met een gesimuleerde Supabase-client bevestigde dat annuleren het wachtwoordformulier vrijgeeft, herstel de knop verbergt en toevoegen, hernoemen en verwijderen het overzicht vernieuwen. Vite geeft de bestaande waarschuwing voor de omvang van de hoofdbundel.

Hervat bij de PR voor profielnavigatie en passkeys vanaf main 9e15115. Controleer CI en de Cloudflare-build. Test daarna op het eigen apparaat via de naam, Passkeys, Passkey toevoegen, uitloggen en Inloggen met passkey. Bij een al gekoppelde passkey volstaat inloggen. Er is geen echte passkey voor de gebruiker geregistreerd of verwijderd.

## Eerdere oplevering

11 december. PR #31 bouwt voort op main 54f5276. De gebruiker bevestigde twee rollen en vroeg ook eigen naam en foto en camerascan voor eten en drinken. De bestaande migratie is toegepast als 20261211221033_roles_and_food_barcodes. De inhoud bleef gelijk. De private bucket en vier policies zijn gecontroleerd. De functie lookup-food is actief. OPTIONS vanaf het portaal geeft 204 en anonieme POST geeft 401.

PR #31 is gemerged als 9e15115. CI 48888378826 op main en de Cloudflare-productiebuild slaagden. Alle 31 tests, de SQL-suite en negen integratietests slaagden, inclusief MFA-rolwissels, audit, privéfoto’s en dubbele barcodes. De beeldtest las een EAN-13. Een staging-product van Open Food Facts werd herkend en ingedeeld als eten. De live versie bedient 100% van het verkeer. HTTP 200 voor /stock en de drie JS-modules met de juiste functieaanroepen, camera=(self) en blob-afbeeldingen bevestigd. Lookup-food v2 is actief. De voorbeeldbuild werkt na toevoeging van previews in wrangler.jsonc.

Hervat bij de fysieke telefoonproef voor scannen en fotokeuze en controleer de resterende Auth-instellingen. PR’s #27–30 blijven apart. De normale git fetch werd geblokkeerd door alleen-lezen .git. De lokale kopie .tmp/remote-20261211.git bevat origin/main op 9e15115. Alle 53 bestanden kwamen overeen vóór deze laatste lokale logregel. Voer bij herstel van Git-schrijfrechten git fetch origin uit en vergelijk de werkboom vóór een lokale synchronisatie.


Bouw de MVP volgens Urenregistratie_AI_bouwspecificatie_v1.1 en houd dit log blijvend bij. De MVP staat op https://hrs.lunarcustoms.com. PR #1 is gemerged in main: f93c0b194012b69111464524cf7e3b5b985a7b88. GitHub CI run 48535555928 is volledig groen: https://github.com/Lauwy222/lunarhours/actions/runs/48535555928.

Op 11 december was openbare registratie nog ingeschakeld. Anonieme toegang staat uit. E-maillogin staat aan en een actieve beheerder heeft een geverifieerde TOTP-factor. Controleer na de dashboardwijziging opnieuw de publieke Auth-instellingen. SMTP, redirects en handmatige acceptatie staan nog open.

## Deployment en configuratie

- Cloudflare-account [opzoeken via Cloudflare-accountlijst]; bestaande Worker lunarhours, script-tag [opzoeken via Worker-metadata].
- Bestaande GitHub Builds-koppeling Lauwy222/lunarhours, main, root /, deploy npx wrangler deploy behouden. Wrangler voert npm run build uit; apart Build command blijft leeg.
- Publieke VITE_SUPABASE_URL/VITE_SUPABASE_PUBLISHABLE_KEY en NODE_VERSION=24 ingesteld voor productie en previews. Geen geheime frontendvariabelen.
- Build [succesvolle productiebuild van 10 december] succesvol voor mergecommit f93c0b1. Node 24.24.0, Wrangler 4.172.1, npm clean-install, 0 auditbevindingen, productiebuild en upload geslaagd.
- Actieve Worker-versie [versie van de gecontroleerde productiebuild] (100% verkeer), deployment [deployment van 10 december 12:28]; 10 december 12:28 Amsterdam. Custom domain hrs.lunarcustoms.com staat enabled en verwijst naar lunarhours.
- HTTP-controle: /, /login, /auth/callback en /reset-password geven 200 met de app-HTML. CSP, no-store, DENY en nosniff effectief aanwezig. Productie-JS bevat de juiste publieke Supabase-configuratie.
- Cloudflare voegt een inline JavaScript Detection-script aan HTML toe. De strikte CSP laat geen inline scripts toe; de eigen app gebruikt externe modules. Geen zonebrede instellingen gewijzigd; browsercontrole blijft open.
- Wrangler wordt momenteel door npx opgehaald, niet project-lokaal gepind. Voor reproduceerbaarheid later met lockfile vastzetten en CI opnieuw uitvoeren.

## Afgerond en gecontroleerd

- React/TypeScript/Vite, Nederlandse responsive schermen: login/reset/MFA, eigen uren, klant/intern/prive, teamdashboard/CSV, maandgewichten/verdeling, voorraad en adminbeheer.
- Acht tabellen met RLS, live rol/status/MFA-controles, kolomrechten en historie van uren, gewichten en rolwissels.
- Supabase project (identificatie via het Supabase-dashboard) (EU, het bevestigde Lunar Customs-project) expliciet bevestigd. Migraties: 20261208230007_lunarhrs_core, 20261208230226_restrict_default_trigger, 20261209132327_account_service_grants, 20261209132834_trim_entry_whitespace.
- Expliciet toegestane service_role SELECT op profiles en uitsluitend UPDATE display_name/is_active toegepast; UPDATE role en anon SELECT blijven geblokkeerd.
- Edge Function manage-users v1 gedeployd. Valideert getUser/getClaims, live actieve adminrol en AAL2 voordat service-role client ontstaat. Gateway verify_jwt=false; functie verzorgt verificatie.
- 31 lokale tests geslaagd. SQL-tests draaien uitsluitend in een lege CI-stack met synthetische gegevens.
- Negen integratietests dekken ook rolwissels en servercontroles voor profielfoto’s en productbeheer.
- De security advisor meldde op 11 december dat de controle op eerder gelekte wachtwoorden uit staat.
- Eerste beheerder actief met MFA. Nieuwe profielen beginnen als inactief teamlid.

## Nog open

- Hosted signup uitschakelen; minimum 12 tekens, exacte productie-redirects, TOTP en SMTP controleren. Lokale config verandert hosted instellingen niet.
- Test scannen en fotokeuze op een fysiek toestel.
- Uitnodigings-/resetmail echt afleveren; volledige manage-users-flow, browserformulier/toetsenbord/mobiel, praktijk-CSV >1000 rijen en backupherstel.
- Browsercontrole geblokkeerd: in-app browserroute ontbreekt; Windows computer-use stopte wegens ontbrekende URL-policyhandhaving. Geen alternatieve browserautomatisering om deze beperking heen.
- Geen betaalde infrastructuur activeren en geen echte teamgegevens voor tests. Categorieen/gewichten, bewaarbeleid en herstelprocedure voor gebruik bevestigen.

## Werkboom en hervatten

- Lokale main was bij hervatten 54f5276. Alle zes toenmalige GitHub-branches zijn opgehaald in de genegeerde lokale kopie .tmp/remote-20261211.git wegens alleen-lezen Git-metadata in de werkmap. PR’s 27–30 staan los van deze wijziging. Controleer de remote head en git status voordat je verdergaat.
- GitHub voert de controles uit bij elke update van de PR. Cloudflare bouwt automatisch na een merge naar main.
- Lokaal werkt npm run check. Docker Desktop is niet bereikbaar. GitHub CI start een wegwerpomgeving inclusief Storage.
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
