# Acceptatie voor ingebruikname

Bron: Urenregistratie_AI_bouwspecificatie_v1.1 (213 regels, 32126 bytes), inclusief nieuw aangeleverde kopie van 9 december. De onderstaande status is een ontwikkelcheckpoint, geen productieverklaring.

| Onderdeel                                                      | Bewijs / nog uitvoeren                                                                                               |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| TypeScript, lint, productiebuild                               | Geslaagd: typecheck, lint, 28 unit tests en productiebuild; zie VOORTGANG.md                                          |
| Rekenen, categorieen, restcenten, CSV en DST                   | Geautomatiseerde unit tests in tests/core.test.ts                                                                    |
| RLS, grants, MFA-claims, deactivatie, overlap, audit, voorraad | Bijgewerkte tests/database.sql geslaagd met gesimuleerde claims en rollback              |
| Echte member/admin-JWT en TOTP                                 | tests/auth.integration.mjs toegevoegd, nog draaien tegen verse lokale stack/CI                                       |
| Concurrente urenoverlap en laatste voorraaditem                | Echte parallelle HTTP-verzoeken in Auth-integratiesuite; uitslag nog afwachten                                       |
| Uitnodigen en resetten via e-mail                              | Handmatig in testomgeving met echte aflevering; nog open                                                             |
| Accountfunctie, deactivatie en heractivatie                    | Code aanwezig; beperkte service-role grants afzonderlijk geverifieerd; volledige flow nog open                       |
| Maandrapport tegenboeking over maandgrens                      | Controleer een tegenboeking in latere maand en oorspronkelijke persoon; SQL-rapport gebruikt oorspronkelijke mutatie |
| CSV met meer dan 1000 rijen                                    | Unit-paginering geslaagd; nog een praktijkexport met testdata beoordelen                                             |
| Mobiel 390px / desktop 1440px                                  | Browserautomatisering geblokkeerd; nog visueel en met toetsenbord beoordelen                                         |
| Signup uit, 12 tekens, redirects, SMTP, TOTP                   | Lokaal geconfigureerd; hosted instellingen nog te controleren                                                        |
| Cloudflare-domein, SPA-routes en headers                       | Configuratie aanwezig; online bereikbaarheid en effectieve headers nog te controleren                                |
| Supabase security advisor                                      | Geen bevindingen na alle vier migraties (9 december 2026)                                       |
| Kwetsbaarheden in dependencies                                 | Registry lokaal niet bereikbaar; npm audit in CI                                                                     |
| Backup/herstel, bewaartermijn, afspraken categorieen/gewichten | Beheerafspraken en herstelproef nog open                                                                             |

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
