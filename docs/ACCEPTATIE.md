# Acceptatie voor ingebruikname

Bron: Urenregistratie_AI_bouwspecificatie_v1.1 (213 regels, 32126 bytes), inclusief nieuw aangeleverde kopie van 9 december. De onderstaande status is een ontwikkelcheckpoint, geen productieverklaring.

| Onderdeel                                                      | Bewijs / nog uitvoeren                                                                                               |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| TypeScript, lint, productiebuild                               | Geslaagd: typecheck, lint, 28 unit tests en productiebuild; zie VOORTGANG.md                                          |
| Rekenen, categorieen, restcenten, CSV en DST                   | Geautomatiseerde unit tests in tests/core.test.ts                                                                    |
| RLS, grants, MFA-claims, deactivatie, overlap, audit, voorraad | Bijgewerkte tests/database.sql geslaagd met gesimuleerde claims en rollback              |
| Echte member/admin-JWT en TOTP                                 | 6/6 echte Auth/JWT/TOTP-tests geslaagd in CI run 48416926905                                       |
| Concurrente urenoverlap en laatste voorraaditem                | Geslaagd met echte parallelle HTTP-verzoeken in CI                                       |
| Uitnodigen en resetten via e-mail                              | Handmatig in testomgeving met echte aflevering; nog open                                                             |
| Accountfunctie, deactivatie en heractivatie                    | Code aanwezig; beperkte service-role grants afzonderlijk geverifieerd; volledige flow nog open                       |
| Maandrapport tegenboeking over maandgrens                      | Geslaagd in SQL-suite: latere maand, oorspronkelijke inactieve persoon en correcte totalen |
| CSV met meer dan 1000 rijen                                    | Unit-paginering geslaagd; nog een praktijkexport met testdata beoordelen                                             |
| Mobiel 390px / desktop 1440px                                  | Browserautomatisering geblokkeerd; nog visueel en met toetsenbord beoordelen                                         |
| Signup uit, 12 tekens, redirects, SMTP, TOTP                   | Lokaal geconfigureerd; hosted signup staat nog aan (10 december); gebruiker gevraagd dit uit te zetten. Overige hosted instellingen open                                                        |
| Cloudflare-domein, SPA-routes en headers                       | Live 10 december: /, /login, /auth/callback, /reset-password geven 200/app-HTML; CSP/no-store/DENY/nosniff bevestigd                                |
| Supabase security advisor                                      | Geen bevindingen na alle vier migraties (9 december 2026)                                       |
| Kwetsbaarheden in dependencies                                 | Volledige npm audit inclusief dev: 0 kwetsbaarheden, CI run 48416926905                                                                     |
| Backup/herstel, bewaartermijn, afspraken categorieen/gewichten | Beheerafspraken en herstelproef nog open                                                                             |

## Cloudcontrole op 10 december

Op de lokale wegwerpstack zijn de SQL-controles geslaagd. In Chromium op 390×844 en 1280×800 zijn de loginpagina, de herstelpagina en de omleiding vanaf een afgeschermde route gecontroleerd. Een synthetisch teamlid kon een werkmoment van 3u30 opslaan en het voorraadoverzicht openen. Een lokale testbeheerder doorliep TOTP-inschrijving en exporteerde februari 2024 via het teamlidfilter. De gedownloade CSV bevatte alle 1.001 verschillende testregistraties, exact 1.001 minuten en één kopregel.

Na de Auth-tests voert `LUNARHRS_TEST_DISPOSABLE=1 bash tests/restore-disposable.sh` een databaseherstel uit in een aparte lokale database. De vergelijking omvat Auth-gebruikers, identiteiten en MFA-factoren, profielen, uren, voorraad, maandgewichten en databasepolicies. De rollen van hetzelfde lokale cluster zijn daarbij beschikbaar. Voor hosted acceptatie zijn de daadwerkelijke backupbron, rol- en Auth-configuratie, Storage-bestanden, bewaartermijn, herstelduur en mailaflevering nog te verifiëren.

## Handmatige controle

1. Nodig een synthetisch teamlid uit, accepteer de link en stel een wachtwoord van minimaal 12 tekens in. Test verlopen en al gebruikte links.
2. Log als member in, registreer 09:00-12:30 en 14:00-17:00: 6 u 30 min, een werkdag. Wijzig en verwijder; totalen moeten direct vernieuwen.
3. Controleer ontbrekende en dubbele tijden op zomertijd-/wintertijdsdagen; kies offsets expliciet. Test 30 november 23:00 tot 1 december 00:00 in november.
4. Controleer admin zonder/met TOTP, accounts deactiveren tijdens actieve sessie en opnieuw activeren. Probeer directe URLs en API-verzoeken namens een ander.
5. Test gewichten zonder instellingen, nulgewichten en bedrag leeg/0/100. Controleer restcenten, audit en behoud van echte uren.
6. Boek 12 beginvoorraad, 2 verbruik en 6 toevoeging; verwacht 16. Test onvoldoende voorraad, ongewijzigde retry, gewijzigde retry en eenmalige tegenboeking. Controleer eigen versus alle mutaties en inactieve producten.
7. Test elke route op mobiel en desktop met native datum/tijd, toetsenbord, foutieve invoer, netwerkfout en dubbele klik. Geen verloren invoer, onbedoelde horizontale pagina-scroll of ruwe serverfouten.
8. Controleer op het echte domein CSP, no-store, iframeblokkade, logout en directe SPA-routes. Controleer dat geen geheime sleutel in de browserbundle staat.

Leg datum, omgeving, testaccounts (geen wachtwoorden/tokens), uitslagen en afwijkingen vast voordat productie wordt vrijgegeven.
