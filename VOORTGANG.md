# LUNARHRS - voortgang en overdracht

Laatst bijgewerkt: 2026-12-14 (Europe/Amsterdam).

## Actuele opdracht en hervatpunt

14 december — Teamstatus en knop Link vernieuwen live gecontroleerd op /admin/users in Admin-Cnza7tKQ.js. Alle controles op 20efec8 geslaagd. Status van het betrokken teamlid was nog open. Volgende stap alleen indien gewenst is SMTP bij Supabase Auth corrigeren en na bevestiging testen. Geen persoonsgegevens of uitnodigingslinks in dit log.

PR #43 na 19 geslaagde integratietests samengevoegd naar main 20efec8. Verouderde link wordt geweigerd, nieuwe link werkt en vervalt na gebruik. manage-users v7 actief en bron exact gelijk. Nog live frontend controleren. Geen echte uitnodiging aangemaakt, vernieuwd of verzonden.

PR #43 met aangepaste meldingen en status. Typecontrole van app en Edge, 66 unittests en 15 offline schermtests geslaagd, inclusief bevestigen of afbreken van link vernieuwen. Nog test van de uitnodigingsstatus in Auth en uitrol.

14 december — De fout kwam van uitnodigen per e-mail met Google 534. De link lukte daarna en het teamlid bestaat éénmaal. Geen nieuwe link aangemaakt. Teamoverzicht en status aanpassen met Link vernieuwen, gerichte feedback en test op het vervallen van de oude link.

14 december — Nieuwe screenshot van fout bij uitnodiging in Teambeheer. Controleer Auth-log en accountstatus zonder uitnodiging te versturen of geheimen te tonen.

14 december — Teamuitnodigingen en uren live. Cloudflare c06d8635 op 100%, alle drie controles op main 42b4e43 geslaagd. Live index-CknpoAqn en schermcode voor beheer, uren, invoer en agenda gecontroleerd. De echte gebruikershandelingen zijn met testaccounts in CI getest. Bij vervolg eerst git status en productieversie vergelijken. Open blijft SMTP 534. Gebruik voorlopig de persoonlijke link onder Teambeheer.

14 december — PR #42 met laatste controles groen. 66 unit-, 19 database/Auth- en 14 lokale schermtests. Herstel bij opnieuw verbinden geslaagd. 6 recente succesvolle customer_desk-aanroepen. manage-users v6 uitgerold en de drie bronbestanden gecontroleerd. Main 42b4e43 heeft dezelfde bestanden. Controleer Cloudflare en live bundels. SMTP 534 blijft een aparte instelling bij Supabase Auth voor uitnodigingen en bij booking-services voor herinneringen. Geen echt account aangemaakt of uitnodiging verzonden.

PR #42 eerste ronde groen, 19 integratietests inclusief eenmalig accepteren en geen gedeeltelijke groepsboeking. Aparte strikte typecontrole van manage-users vond onbekend type properties. Extra controles voor onverwachte respons toegevoegd en getest, inclusief strikte controle. Na laatste CI manage-users en frontend uitrollen.

PR #42 commit 5d7c032. Lokale schermtest na aanpassen van de oude knoptekst voor mail geslaagd. Alle 13 schermtests groen inclusief kopie, overlap, invoer behouden, uitnodigingslink, sluiten en opnieuw laden. GitHub build en Workers Build geslaagd, database en Auth nog controleren vóór uitrol.

14 december — Teambeheer via uitnodigingslink, uren kopiëren en meerdere actieve teamleden selecteren ingebouwd. Bij overlap wordt alles teruggedraaid. Geen opmerkingen kopiëren. Sluitbare foutmeldingen en na verbindingsherstel mislukte leesacties opnieuw laden. 66 lokale tests groen en typecheck en lint geslaagd. Test echte Auth-uitnodiging en groepstransactie in afzonderlijke CI-database vóór uitrol.

PR #41 samengevoegd na drie groene controles, 11 lokale schermtests inclusief herstel bij opnieuw laden geslaagd. Supabase Auth gaf tweemaal Google 534 bij invite. Bouw een aparte eenmalige uitnodiging zonder verzending voor nieuwe teamleden, uitsluiten bestaande accounts. Uren kopiëren via het bestaande leesbeleid en invoer voor meerdere teamleden via één transactie.

14 december — Gebruiker meldt fout op meerdere pagina’s, gebruikers toevoegen lukt niet, uren van anderen kopiëren en meerdere mensen selecteren nodig. Controleer status PR #41, Auth-logs en tijdregistratie. Geen echte uitnodigingen verzenden.

14 december — De fout kwam van /rest/v1/rpc/customer_desk bij pending. Identiek aan de lokale bron voor aanpassing. Alleen de dubbelzinnige SQL-alias vervangen. Productiemigratie 20261214131339_customer_desk_pending_alias toegepast. src/components/CustomerDesk.tsx geeft een gerichte melding met Opnieuw laden. tests/auth.integration.mjs controleert toegang en verzoek voor en na goedkeuring. Nu volledige CI en uitrol.

14 december — Gebruiker meldt blijvende algemene verbindingsfout. In de recente databasefouten staat herhaaldelijk een dubbelzinnige kolomverwijzing e.customer_id. Onderzoek welke functie en welk scherm dit betreft, herstel en test zonder wijzigingen aan echte klantgegevens.

14 december 2026 — Afgerond en live. #40 main 73676ee, GitHub 49293471754 groen en Cloudflare daed91a4 op 100%. Productiepagina /orders leverde de nieuwe teksten in Orders en CustomerEditor. Ingelogd opslaan met echte klantgegevens niet uitgevoerd, dat pad is met testdata gevalideerd. Voor de voorbeeldorder is de btw-basis nog leeg, standaard netto met keuze bruto. Geen bestaande klantnaam of prijs gewijzigd. Volgende stap bij melding over mail blijft appwachtwoord bevestigen en zonder verzending testen. Lokale git main loopt achter op GitHub, wijzigingen behouden. Gebruik git status en vergelijk met main voor vervolgwerk.

PR #40 na 17 geslaagde database- en auth-tests en geslaagde Cloudflare-controle samengevoegd naar main 73676ee. Reguliere productiecontrole volgt. Controleer op de werkorder de knop Bekijk documenten en Koppel en sla verkoopprijs op. Geen automatische overschrijving in bestaande dossiers.

PR #40 op 8a5b43d. 10 offline schermtests geslaagd, inclusief gedeeltelijke naam, btw-instelling, controle van een bestaande prijs, behoud van materiaal en werkomschrijving. Productie v12 van booking-services bevat exact de drie bronbestanden. 0 documenten op de voorbeeldorder na de leesproef. GitHub check geslaagd, database en Workers Build nog bezig.

14 december — booking-services v12 actief zonder tijdelijke diagnose. Volledige naam aanvullen, zoeken op klant en ophalen van offerte/factuur met ID en verkoopprijs nu lokaal in Moneybird.tsx, OrderDocuments.tsx en Orders.tsx. Geen btw-instelling betekent standaard exclusief btw, keuze aanpasbaar. 65 unittests, typecontrole en ESLint geslaagd. Volgende stap is schermtests, CI en uitrol van de frontend.

Moneybird controle geslaagd. Voorbeeldfactuur stond in de lijst, naam was volledig, prijs leesbaar en PDF werd geblokkeerd op het exacte domein moneybirdstorage.com. Na toevoegen van dat domein is de PDF met succes opgehaald zonder doorsturen van tokens, zonder opslaan of mail. Tijdelijke interne diagnose verwijderen bij reguliere uitrol. Werkorder bijwerken via versiecontrole.

Aanvulling 14 december. Schermafbeeldingen tonen fout bij Moneybird-factuur ophalen. Controleer de opgegeven factuur alleen-lezen via serverdiagnose, met alleen technische signalen terug. Verkoopprijs bij koppelen aanvullen op basis van btw-instelling. Materiaalkosten zijn geen verkoopregels. Bestaande prijs alleen na keuze vervangen. Nog geen klant- of orderdata gewijzigd.

14 december — Nieuwe opdracht. Volledige klantnaam bij import, inclusief vooringevulde voornaam, en offerte of factuur per Moneybird-klant kiezen in de werkorder. In src/components/Moneybird.tsx sloeg de import elk gevuld naamveld over. Plan is klantkeuze bij documenten en verkoopprijs, met controle van contact en administratie bij ophalen, handmatig nummer als terugval. Geen bestaande klantgegevens automatisch wijzigen.

14 december 2026 — De gebruiker bevestigt contact@lunarcustoms.com als daadwerkelijke inlogmailbox. Geen wijziging van LUNAR_SMTP_USER nodig. Bestaande controle opnieuw uitgelezen, defaultUser=true, EAUTH 534 app_password, geen verzending. supabase/functions/booking-services/index.ts verwijdert al spaties voor Gmail. Volgende stap is bevestigen welk soort wachtwoord in LUNAR_SMTP_PASSWORD staat en na een wijziging in Agenda de verbinding testen. Geen nieuwe inlogpoging gedaan.

14 december 2026 — Klantafspraken, werkorders en aanvullen vanuit Moneybird zijn live. PR #39 is samengevoegd op main (20109d3). Cloudflare levert lunarhours versie b1567d35 op 100% van het productieverkeer. Supabase booking-services v9 is actief. GitHub Actions 49290232454 geslaagd, inclusief 17 databasetests. Voor de merge slaagden ook 61 unit- en 9 offline schermtests. Eén toekomstige klantafspraak is gekoppeld aan een werkorder. De klant heeft nog geen e-mailadres. Geen mails verstuurd.

Geblokkeerd — Google SMTP 534 vraagt een appwachtwoord voor het juiste inlogaccount. Na bevestiging van nieuwe instellingen eerst in Agenda de mailverbinding zonder verzending testen. Klantmail via Klanten uit Moneybird aanvullen en controleren vóór opslaan. Moneybird-administratie is geverifieerd. Open controles zijn een ingelogde productietest en een echte documentimport. De laatste browsercontrole kon niet worden uitgevoerd doordat de werkomgeving wegviel. Geen lokale processen veronderstellen. Controleer git status en git fetch origin en werk verder vanaf main. Zie supabase/functions/booking-services en VOORTGANG.md. Deze overdracht staat op codex/klantafspraken-documenten na de merge.

Aanvullende opdracht 14 december. Aanvullen vanuit Moneybird, alleen lezen na MFA. Klant zoeken via naam, mail of nummer en lege velden invullen. Op werkorder bedrag incl. of excl. btw overnemen met handmatige controle en aparte opslag. Geen automatische overschrijving of bijwerking van klantgegevens in productie.

PR #39 commit 9f992ad, diff --check schoon en alle 109 bestanden gelijk vóór deze notitie. Na aangepaste instellingen nog EAUTH 534 bij verificatie. booking-services v8 geeft uitsluitend bekende foutcategorie terug. Google vraagt app_password op standaardinlogadres. Geldige Moneybird-administratie. Geen testmail. Beheer kan via Agenda zonder verzenden de verbinding controleren.

Moneybird-administratie via alleen-lezen API gecontroleerd en geldig. Geen klantdocumenten uit productie geopend. SMTP gaf EAUTH 534 bij de verificatie. Geen mail verzonden. Week- en dagmail nu in donkere Lunar-huisstijl met live voorbeeld zonder actieve links op de afspraak. Team krijgt afzonderlijke toelichting, geen interne gegevens in klantmail. Beheer kan de mailverbinding zonder verzending testen. 8 lokale offline tests opnieuw geslaagd met beide voorbeelden. Nu definitieve build en CI.

Bericht gebruiker over toegevoegde instellingen en donkere Supabase-stijl verwerken. Eerste serverproef vond productie-eis voor expliciete WHERE. Opgelost via 20261214123911_mail_config_singleton, geautomatiseerde cronaanroep bereikt nu mail_worker. Nog SMTP-verificatie en Moneybird-toegang controleren via afgeschermde probe zonder verzending.

Supabase 20261214123720_customer_reminders na CI 49287161532 met 17 tests toegepast. 1 afspraak aan 1 werkorder gekoppeld, 0 ingevulde klantmailadressen, 0 verzendingen. Klantmailtaak gepland, order-pdfs privé, geen anonieme desk of teamtoegang tot mail_worker. Alle 8 offline DOM/SDK-tests groen incl. klantverzoek en tijdslot. Controleer proefaanroep zonder mail, daarna volledige frontend naar PR #39.

PR #39 eerste 17 integratietests geslaagd, incl. beperkte klantlink, acceptatie, PDF-rechten en winter/zomertijd. booking-services v2 gedeployed met cron- en MFA-controle, publieke GET 405 en POST zonder login 401 gecontroleerd voor v1. 59 unittests groen. Automatische controle blokkeerde lokale vervolgcontrole wegens Visual Studio-telemetrie. Voor lokale schermtest alleen testdata en fetch geblokkeerd, build via GitHub CI controleren.

PR #39 op codex/klantafspraken-documenten gestart met SQL en integratietests. Eén klantafspraak per werkorder, tijd vast bij gekoppelde klant, wijzigingslink met gehashte sleutel, privébucket voor admin-PDF’s. Nu serverfuncties en UI. Nog niet toegepast of live.

14 december. Keuzes bevestigd. Bestaande PDF's én Moneybird, klant dient wijzigingsverzoek in via link, mail 10.00 Amsterdam op dag -7 en -1 van contact@lunarcustoms.com. Afspraak maakt zelf de werkorder. Er is één toekomstige klantafspraak met auto zonder werkorder en geen ingevulde klantmailadressen. Bestaande afspraak meenemen. Geen Cloudflare-maildomein. SMTP via aparte Supabase Edge-geheimen met TLS 465, Moneybird alleen server-side. Geen echte testmail.

14 december. Opdracht klantvriendelijke werkzaamheden aanpassen zonder datumwijziging, mail een week en dag vooraf en offerte/factuur per werkorder downloaden. Eerst bestaande agenda, documentopslag en mailvoorzieningen controleren.

13 december 2026. Afgerond en live. Eerst PR #37 (16a8d02) voor iPhone-passkeys, daarna 3, 4, 2, 1 via PR #38 (main 2726068). GitHub-runs 49162673871 en 49163625070 en Cloudflare groen. Laatste run 55 unit- en 16 integratietests. npm.cmd run check plus lokaal 7 DOM/SDK-tests met testgegevens via node node_modules/vitest/vitest.mjs run --config .tmp/dom-check/vite.config.mjs. Geen lopend proces. Diff-check schoon. Alle 99 bestanden kwamen overeen met main vóór deze lokale notitie. Lokale git-index loopt achter, gebruik vergelijking met origin/main in .tmp/remote-20261211.git, reset niets.

Live /login, /, /admin/finance, /admin/purchasing, /tasks, /orders en /profile serveren index-Dp83Ea_y met gecontroleerde modules. src/auth/devicePasskey.ts, pages.tsx en PasskeySettings.tsx bieden conditioneel invullen op het e-mailveld, registratie op apparaat met residentKey required, en aparte keuze voor ander apparaat. Supabase-loginchallenge gecontroleerd voor hrs.lunarcustoms.com, 300 seconden, geen beperking tot een sleutel. MFA intact. Volgende praktijkproef is op iPhone in Safari op e-mail tikken, zo nodig via naam > Passkeys lokaal toevoegen. Geen echte ingelogde productietest, fysieke iPhone- of Face ID-proef gedaan.

Supabase 20261213210114_team_operations toegepast en gelijk aan geteste SQL. Vijf nieuwe tabellen met RLS, nul direct leesbaar, geen anonieme RPC of directe financials. Nog steeds 4 tijdregels, 6 producten en 0 orders bij controle. Geen productievoorbeelden of bestellingen. Mijn uren heeft een serverklok met pauzes, overlapcontrole en lokale middernachtsplitsing. Uitklokken voor werkwissel, correctie via urenoverzicht. Beheer > Financiën gebruikt de boekdatum per order, expliciete btw-basis, handmatige kosten en geregistreerde uren, incomplete en geannuleerde orders buiten totalen. Inkoop rekent met vrije voorraad en levert concept-CSV. Eerst per artikel minimum, doel en leverancier instellen. Toewijzing verleent toegang tot werkorder en foto's zonder bedragen. Klok uit vóór wegnemen van toegang. Geen automatische agendamails. Bestaande SMTP-/registratiepunten #3 en #4 en Supabase-waarschuwing voor gelekte wachtwoorden blijven open.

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
