# LUNARHRS - voortgang en overdracht

Laatst bijgewerkt: 2026-12-13 (Europe/Amsterdam).

## Actuele opdracht en hervatpunt

Supabase 20261213210114_team_operations gelijk aan geteste SQL. Alle vijf tabellen RLS, nul direct leesbaar, geen anonieme RPC of directe toegang tot financials. Nog steeds 4 tijdregels, 6 producten, 0 werkorders. Productie geen testrecords. PR #38 UI klaar voor volledige CI.

PR #37 main-run 49162673871 en Cloudflare groen. PR #38 eerste commit df07a2c doorstaat 16 integratietests (run 49163002786). Supabase team_operations toegepast als 20261213210114. Lokale UI alle vier onderdelen, 55 unittests, lint, typecheck, build en 6 DOM/SDK-tests groen. Controleer live rechten en aantallen, test de nieuwe schermen en push alle wijzigingen voor hercontrole.

Live /login HTTP 200 met index-DcP22Nap, username webauthn, conditional en Profile-Csktuif5 inclusief apparaatkeuze. #10 inkoop lokaal toegevoegd, vrije voorraad minus reserveringen, concept-CSV, leveranciershistorie. Geen bestellingen. Nu #9 per taak toewijzen met expliciet werkordertoegang en beheerrechten, daarna complete controles.

PR #37 na drie groene controles gemerged op 16a8d02, uitrol controleren via /login. #19 financiële berekening en pagina lokaal toegevoegd, route en tests volgen. Boekmaand per order, handmatige kosten, ontbrekende waarden of annulering uitgesloten. Nu #10 leveranciers en minimumvoorraad.

PR #37 ac3cc58. Workers en check groen, database loopt. #6 prikklok gestart in 20261213205105_team_operations.sql, src/components/Clock.tsx en Hours.tsx. Serverminuten, pauzes, versies, atomaire boekingen gesplitst op lokale middernacht, annuleren met audit. Nog dispatcher en integratietests toevoegen. Nu #19 financiële brongegevens per werkorder.

Passkeycontrole lokaal groen, 53 unittests, 6 DOM/SDK-tests, typecheck, lint en build. Bestaande waarschuwing bundel >500 kB. Nu GitHub en Cloudflare controleren.

Mobiel lokaal gebouwd in src/auth/devicePasskey.ts, pages.tsx en PasskeySettings.tsx. De geïnstalleerde Supabase-client geeft conditional mediation niet door. Gebruik de tweestaps-API, lokale registratie met platform en residentKey required, behoud standaard alternatieve keuze en MFA. Testfixture aangepast voor typecheck, lint en hoofdletters in React-markup. npm.cmd run check en DOM-tests lopen, fysiek Apple-apparaat nog onbeproefd.

13 december 2026. Eerst passkey op telefoon herstellen (alleen QR op iPhone). Onderzoek src/auth, SDK en ondersteuning Wachtwoorden, daarna tests en eigen uitrol. Vervolgens 3 prikklok, 4 financiën, 2 inkoop, 1 taaktoewijzing. Uitgangspunt #36.

13 december 2026. Werkorders uit PR #36 zijn live op main 9bb682e. GitHub-run 49157027648 en Cloudflare groen. Alle 89 bestanden kwamen voor de lokale logupdate overeen. HTTP 200 op /orders en live index-DVhjuU_U met gecontroleerde modules Orders, Customers, Agenda en EntryEditor.

Migratie 20261213195941_work_orders toegepast en gecontroleerd. Beide tabellen met RLS, geen directe inzage of anonieme RPC, fotobucket privé. Vier bestaande urenregels bleven ongekoppeld. De beheerder maakt werkorders voor een klantauto of intern project, kiest verantwoordelijke, status en deadline, koppelt afspraken, beheert checklist en vult bedragen zelf in. Voorraad via de afspraken. Verantwoordelijke en genodigden van gekoppelde actieve afspraken kunnen werken met taken, uren en foto's. Financiële bedragen en historie alleen voor beheer. Bij afsluiten eerst reserveringen afhandelen. Afspraken worden apart geannuleerd.

50 unit-tests, 14 integratietests en SQL-controles groen. Zes DOM-tests met testgegevens inclusief order vanuit klant, checklist, bedragen en urenformulier. Teamlidtest zonder financiële velden geslaagd. Nog geen ingelogde productietest of fysieke mobiele fotoproef. Geen voorbeeldwerkorders in productie gemaakt. Vervolg is praktijkcontrole en verdere taaktoewijzing per medewerker (#9), minimumvoorraad en leveranciers (#10). #3 en #4 blijven open. Geen wijzigingen aan mail of publieke registratie.

13 december, statuscontrole na #35. Main 6f3d8d9 is groen. GitHub telt 25 open issues en vier concept-PR's (#27–30), deels overlappend met live functies. Productie meldt disable_signup=false. Geen nieuwe uitnodigingen sinds de SMTP-fout op 12 december om 17.19 uur en geen recente uitnodigingsresultaten in de Auth-logs. Alle zes actieve voorraadartikelen missen nog een barcode. Geen testmail of instellingenwijziging gedaan. Advies bij vervolg is eerst #3 en #4 afronden, dan werkorders per auto (#8). Agendamails staan op verzoek geparkeerd.

13 december 2026. PR #35 is live op main 6f3d8d9. GitHub-run 49154704079 en Cloudflare groen. Alle 83 repositorybestanden kwamen voor deze lokale logupdate overeen. HTTP 200 op /customers, bundel index-BSa5wYTp, klanten-, formulier- en agendamodules en de RDW-toestemming in de CSP zijn live gecontroleerd.

Supabase 20261212165117_vehicle_details is toegepast met behoud van RLS en de toegangscontrole per afspraak. Nieuwe klant en eerste auto worden in één transactie opgeslagen, extra auto’s zijn optioneel. Laatste actieve voertuig blijft gekoppeld. Agenda kiest de enige actieve auto of vraagt een keuze. Per auto uitvoering, interieurkleur, dak en extra opties handmatig. RDW vult via expliciete actie merk, model, carrosserie, exterieurkleur, eerste toelating, variant en technische uitvoering. Bouwjaar en commerciële uitvoering blijven apart.

48 unit-tests en 13 integratietests geslaagd, plus vijf lokale DOM-tests met testgegevens. De echte lookupPlate-functie gaf zeven velden terug voor een openbare voorbeeldrij via Node met Windows-systeemcertificaten. Geen klant in productie aangemaakt. Geen ingelogde productietest. Geen lopende werkzaamheden voor #35. Volgende praktijkcontrole met eigen klant bij intake. SMTP-status van #34 en fysieke barcodeproef niet opnieuw gecontroleerd.

12 december 2026. PR #34 is live op main 501dedd. GitHub-run 48997716038 en Cloudflare zijn groen. HTTP 200 en live index-4GR7FmSf met gecontroleerde modules Customers, Agenda, Profile, Stock en Admin. De 79 repositorybestanden kwamen voor deze lokale logupdate overeen met origin/main in .tmp/remote-20261211.git. De gewone lokale Git-index is ouder. Controleer die voor een volgende wijziging.

Klantenbeheer, voertuigdossiers, contactgegevens per uitnodiging, afspraken met briefing, materiaalreserveringen en werkelijk verbruik zijn gepubliceerd. Oude losse klantnamen blijven handmatig te koppelen. Mijn profiel bevat eigen e-mail en wachtwoord. Migraties 20261212161223_customer_workshop en 20261212162247_garage_stock staan op Supabase. Vier afgeschermde tabellen, geen directe klanttoegang en geen anonieme CRM-toegang bevestigd. Voorraad toont werkplaatsartikelen en zoekt barcodes in de eigen catalogus. Zes producten opnieuw ingedeeld met onveranderde hash voor id, naam, eenheid en aantal, vijftien mutaties behouden. Geen barcodes op deze zes bij controle. PR #28 blijft apart.

Fout 409 uit screenshots van /admin/users bleek tweemaal Google SMTP 534 om 17.19 uur. Geen account voor het getoonde adres. Gebruiker gevraagd app-wachtwoord direct in Supabase in te stellen. Geen echte uitnodiging verstuurd. manage-users v2 geeft gerichte meldingen en is actief. De drie bronbestanden zijn gelijk aan de geteste code en GET levert de verwachte 405.

Alle 45 unit-tests, typecheck, lint, build, SQL-suite en 13 integratietests slagen, inclusief MFA en twee uitnodigingen via lokale SMTP. Vijf lokale DOM-proeven met testdata geslaagd, inclusief voorraad, barcode en de SMTP-melding. Volgende stap na herstel door de gebruiker is de aflevering controleren via Auth-logs. Geen testmail zonder toestemming. Ingelogde productieproef en fysieke camera blijven open. Agendamails op verzoek geparkeerd.

PR #33 is live als d63ac99. GitHub-run 48994483407 op main en de Cloudflare-productiebuild zijn geslaagd. HTTP 200 voor /agenda en de live module Agenda-CsLr4Bq4 bevat inplannen, uitnodigen, beschikbaarheid, aanmelden en afmelden. De 65 bestanden kwamen voor deze lokale logupdate overeen met origin/main in .tmp/remote-20261211.git. Handmatige telefoonproef met een eigen teamaccount blijft open.

De SQL-suite en tien integratietests zijn geslaagd, inclusief aanmelding met eigen tijden en beveiliging tegen andermans account, verschoven of geannuleerde afspraken. Migratie 20261212155334_team_agenda staat op Supabase. RLS voor alle vijf tabellen, geen rechtstreekse inserts en geen anonieme schrijfacties bevestigd. Lokaal slagen 38 tests, typecheck, lint en bundeling. Afzonderlijke DOM-proef met gesimuleerde data bevestigt navigatie per week/maand, klant inplannen, aanmelden van 11.00 tot 14.30 uur en afmelden.

Bijstelling 12 december. Prioriteit is aanmelden voor shifts. Volgens de gebruiker werkt Supabase Auth-mail, maar andere mails mogen voorlopig wachten als de koppeling ontbreekt. Er is geen aparte SMTP-configuratie voor agendamails beschikbaar. Geen maildienst of verzending activeren. Houd meldingen in de app en bouw tijden per shift.

12 december. Nieuwe opdracht voor #2. Klanten inplannen, eigen beschikbaarheid van/tot, weekmail maandag 08.00 uur en herinnering de dag ervoor om 18.00 uur via de bestaande SMTP-server, Nederlandse tijd. Uitgangspunt is main a49bdb9. PR #33 gestart met de afgeschermde agenda en integratietest (10ea108). Wijzigingen van begin of einde vragen opnieuw bevestiging. Alleen de beheerder en genodigden zien de klantgegevens. Bouw nu de weergave en mailplanning. Geen echte testmails naar het team.

12 december. Statusvraag beantwoord. GitHub main a49bdb9 heeft groene controles. Er zijn 25 open issues (#2–26, inclusief roadmap en ontwikkelworkflow). De vier concept-PR’s #27–30 hebben mergeconflicten en mislukte Cloudflare-previews op hun laatste commit. De GitHub-tests op die commits zijn groen. Supabase meldt nog openbare registratie en actieve passkeys. Nieuwe profielen zijn standaard inactief.

Aanbevolen volgende stap bij verdere ontwikkeling is #3 en #4 oppakken. Werk #27 bij tegen main, controleer de uitnodigingsflow en echte mailaflevering en rond de productie-instellingen af. De gedeelde planning staat in #2. Bij #5 en #11 zijn profiel en barcodes gedeeltelijk geleverd. Geen wijzigingen aan de applicatie of productie voor deze statusvraag.

## Profiel en passkeys

11 december. De gebruiker wil het profiel openen via naam en foto en passkeys gebruiken. Supabase meldt passkeys actief en geeft hrs.lunarcustoms.com als RP ID. In src/components/Shell.tsx en src/styles.css is de losse link vervangen door de klikbare identiteit, ook mobiel. In src/data/client.ts, src/auth, src/main.tsx en src/routes/Profile.tsx staan de inlogknop en het toevoegen, hernoemen en verwijderen van eigen passkeys. Wachtwoord, herstel en de bestaande MFA-controle blijven gelden. Typecheck, lint en de 31 bestaande tests zijn geslaagd.

npm.cmd run check geslaagd met 35 tests, inclusief vier tests in tests/passkeys.test.ts. De afzonderlijke lokale DOM-proef met een gesimuleerde Supabase-client bevestigde dat annuleren het wachtwoordformulier vrijgeeft, herstel de knop verbergt en toevoegen, hernoemen en verwijderen het overzicht vernieuwen. Vite geeft de bestaande waarschuwing voor de omvang van de hoofdbundel.

PR #32 op 75bf523 is gemerged als a49bdb9. De preview en applicatiecontroles slaagden, evenals een lokale proef met de echte SDK en gesimuleerde browser en server. Bij run 48891030051 was poort 54322 op de runner bezet. De nieuwe databasejob slaagde met de SQL-suite en negen integratietests. In .tmp/remote-20261211.git is origin/main bijgewerkt. Alle 56 bestanden behalve deze aanvullende notities komen overeen. De hoofdwerkmap heeft nog de oudere alleen-lezen Git-index.

Afgerond op productie. GitHub-run 48891553410 en Cloudflare zijn groen. /login en /profile gaven HTTP 200. De live modules index-CIZpJXYg en Profile-BHab9xy6 komen overeen met de lokale build en bevatten de profiellink, inlogknop, passkeybeheer en bestaande MFA-controle.

Test op het eigen apparaat via de naam, Passkeys, Passkey toevoegen, uitloggen en Inloggen met passkey. Bij een al gekoppelde passkey volstaat inloggen. Er is geen echte passkey voor de gebruiker geregistreerd of verwijderd.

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
