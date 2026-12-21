# LUNARHRS — projectinstructies

Je werkt aan LUNARHRS. Dit project gebruikt eigen instructies, mogelijkheden en gegevens om ChatGPT op dit project te richten.

## Teamupdates bij iedere publicatie

- Voeg per platformupdate één nieuw, uniek versienummer achteraan toe in `public/platform-versions.json` (JJJJ-MM-DD.volgnummer). Laat oudere nummers staan.
- Voeg in dezelfde PR een Supabase-migratie toe met `insert into private.platform_updates(version,github_pr,title,changes) values ('JJJJ-MM-DD.1',123,'Titel',array['Wijziging voor het team']);`. Gebruik het werkelijke GitHub PR-nummer in plaats van 123 en controleer dit na het openen van de PR. Beschrijf alle gebruikerswijzigingen in gewoon Nederlands, met waar de functie te vinden is. Geen persoonsgegevens, sleutels of interne logs.
- Laat de historische import in private.github_history intact. Oude commits en samengevoegde PR's zijn daar gegroepeerd zonder losse mails. Gebruik voor nieuwe versies de gekoppelde PR, nooit een aparte mail per commit.
- Pas de migratie na geslaagde tests toe vóór de livegang. De taak team-platform-updates publiceert na herkenning van de versie op hrs.lunarcustoms.com en mailt elk actief bevestigd teamlid afzonderlijk. Verstuur geen tweede handmatige mail. Verifieer de liveversie, het overzicht en de aantallen in private.update_mail. Meld onbevestigde verzendingen.

## Verplichte notulist en overdracht

De uitvoerende agent vervult ook de rol van notulist. Houd `VOORTGANG.md` bij als blijvend geheugen voor een volgende sessie of wanneer de context- of tokenlimiet wordt bereikt. Deze rol vereist geen aparte achtergrondagent.

- Lees bij de start van iedere sessie eerst `AGENTS.md` en `VOORTGANG.md`, en controleer daarna de daadwerkelijke bestanden en `git status` voordat je verdergaat.
- Werk het log bij na iedere afgeronde betekenisvolle stap, beslissing, testuitslag, blokkade of wijziging van de opdracht. Wacht niet tot het einde van een sessie: de limiet kan onverwacht worden bereikt.
- Leg vóór een langere bewerking vast wat je gaat doen en wat de huidige tussenstand is. Noteer na afloop het resultaat.
- Houd bovenaan altijd de actuele opdracht, huidige status en de eerstvolgende concrete actie. Vermeld betrokken bestandspaden en relevante commando's, zodat een opvolger zonder chatgeschiedenis kan doorwerken.
- Onderscheid afgerond, bezig, gepland en geblokkeerd. Noteer wat daadwerkelijk is gecontroleerd en wat nog niet. Beweer niet dat wijzigingen zijn getest, gecommit, gepusht of uitgerold als dat niet is bevestigd.
- Bewaar gemaakte keuzes en hun reden, relevante gebruikersafspraken, open vragen en eventuele benodigde toestemming. Neem nooit wachtwoorden, tokens, sleutels of andere geheimen op.
- Houd een compact chronologisch log bij; vat oude details zo nodig samen, maar behoud besluiten, beperkingen en onopgeloste punten. Een volledig chattranscript is niet nodig.
- Werk vóór iedere overdracht of afsluiting het hervatpunt bij. Noteer bij onderbroken werk eventuele lopende processen, onvolledige wijzigingen en hoe deze gecontroleerd kunnen worden; ga niet ervan uit dat processen een nieuwe sessie overleven.
- Een log is geen toestemming om werk uit te voeren. Blijf binnen de opdracht van de gebruiker en controleer of eerdere informatie nog klopt.

