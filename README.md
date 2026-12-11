# LUNARHRS

Interne uren- en voorraadregistratie voor Lunar Customs. React, TypeScript, Vite en Supabase; hosting als Cloudflare Worker met static assets. Een organisatie, een repository, twee rollen.

De MVP staat op [hrs.lunarcustoms.com](https://hrs.lunarcustoms.com). Cloudflare-deployment en HTTP-controle van routes/headers zijn op 10 december 2026 geslaagd. **Nog niet productieklaar:** de acceptatiecontrole in [docs/ACCEPTATIE.md](docs/ACCEPTATIE.md) moet worden afgerond, inclusief uitnodigings-/resetmails en schermcontrole. Zie [VOORTGANG.md](VOORTGANG.md) voor de laatst aantoonbaar gecontroleerde stand.

## Functionaliteit

- Eigen werkmomenten toevoegen, wijzigen en verwijderen; klantwerk, intern bedrijfswerk en privewerk. Duur, dagen en categorietotalen worden berekend.
- Europe/Amsterdam, expliciete keuze bij dubbele wintertijd, weigering van ontbrekende zomertijd en werk tot volgende middernacht.
- Admin: teamoverzicht, alle uren, veilige volledige CSV, accountbeheer, wijzigingshistorie en maandafspraken.
- Gewogen verdeling met gehele rekeneenheden en exacte restcenten; geen standaardafspraken, betalingen of salarisadministratie.
- Voorraad, eigen verbruik/toevoegingen, productbeheer, correcties en eenmalige tegenboekingen. Voorraadmutaties zijn transactioneel en onveranderbaar.
- Databasebeveiliging: live accountstatus, admin-AAL2, RLS en kolomgrants; overlapcontrole en audit in dezelfde transactie.

## Lokaal ontwikkelen

Gebruik Node 24 (minimaal 22.12) en npm. Versies en integriteitshashes staan in de lockfile.

```sh
npm ci
```

Kopieer `.env.example` naar `.env.local` en stel `VITE_SUPABASE_URL` en `VITE_SUPABASE_PUBLISHABLE_KEY` in. Alleen een publieke publishable key is toegestaan; voor de lokale Supabase-stack kan ook de lokale anon JWT worden gebruikt. Gebruik nooit een secret/service-role key in een `VITE_` variabele. De build weigert ongeldige of geheime sleutels.

```sh
npm run dev
npm run check
```

De ontwikkelserver luistert op `http://127.0.0.1:5173`. Zonder configuratie verschijnt een instelscherm, geen nepdata. `npm run check` voert typecheck, lint, unit tests en productiebuild uit. Productieassets worden geschreven naar `dist/`.

## Supabase

Het project in eu-west-1 gebruikt vijf migraties en de functies manage-users en lookup-food. Een actieve administrator heeft TOTP ingesteld. Voeg voor latere schemawijzigingen altijd een nieuwe migratie toe.

Voor lokale ontwikkeling: installeer Docker Desktop en Supabase CLI 2.114.0. Controleer opdrachten bij een CLI-upgrade met `--help`.

```sh
supabase start
supabase status
```

`supabase/config.toml` is lokale configuratie: lokale redirects, publieke signup uit, minimumwachtwoord 12 tekens en TOTP aan. Het bestand verandert niet automatisch de hosted Auth-instellingen. Gebruik een aparte testomgeving; nooit echte teamgegevens voor tests.

Let op: bij CLI 2.114.0 houdt `[auth.email].enable_signup = true` de e-mailprovider en wachtwoordlogin actief. De globale `[auth].enable_signup = false` blokkeert nieuwe publieke registraties. Zet niet beide uit: dat blokkeert ook bestaande accounts. De Auth-integratietest controleert beide gedragingen.

Voor een nieuw hosted project: maak eerst een backup indien er gegevens bestaan, controleer project-ID en migratiegeschiedenis, link vervolgens de CLI en pas de migraties toe. Voer geen reset uit tegen een hosted database. Het hier gekoppelde project heeft de migraties al; niet nogmaals handmatig uitvoeren. `src/data/database.types.ts` is gegenereerd uit het schema en moet bij schemawijzigingen opnieuw worden gegenereerd.

### Hosted Auth-instellingen voor ingebruikname

Controleer deze in het Supabase-dashboard voordat teamleden worden uitgenodigd. Op 10 december rapporteerde de publieke Auth-config nog `disable_signup=false`: zet publieke signup uit; de emailprovider stond correct aan en anonymous sign-in uit.

| Instelling                               | Waarde                                                       |
| ---------------------------------------- | ------------------------------------------------------------ |
| Public email signup en anonymous sign-in | Uit                                                          |
| Emailprovider / wachtwoordlogin          | Aan; uitsluitend publieke registratie uitschakelen           |
| Minimumwachtwoord                        | 12 tekens, server-side                                       |
| Site URL                                 | `https://hrs.lunarcustoms.com`                               |
| Redirect URL                             | `https://hrs.lunarcustoms.com/auth/callback`                 |
| Redirect URL                             | `https://hrs.lunarcustoms.com/reset-password`                |
| TOTP enrollment en verification          | Aan                                                          |
| SMTP                                     | Productiegeschikte provider, afzender en domeinauthenticatie |
| Auth rate limits                         | Controleer passend bij teamomvang en SMTP-limieten           |

Geen wildcards in productie en geen betaalde provider activeren zonder toestemming. Test uitnodiging en herstel daadwerkelijk met een testmailbox in de testomgeving. De generieke resetmelding bewijst niet dat de provider e-mail heeft afgeleverd. Bevestig ook de betekenis van categorieen en financiele afspraken voor ingebruikname.

### Eerste administrator

Maak na toestemming het gewenste account aan via de beveiligde Supabase Auth-beheeromgeving. De trigger maakt het profiel standaard als **inactief teamlid**; gebruikersmetadata kan dit niet veranderen. Zoek de exacte Auth-gebruikers-ID op en voer als projectbeheerder uit:

```sql
update public.profiles
set display_name = 'NAAM', role = 'admin', is_active = true
where id = 'EXACTE-AUTH-UUID';
```

Controleer dat precies de bedoelde rij is bijgewerkt. Log in en activeer TOTP. Zonder tweede factor kan een admin alleen het eigen actieve profiel lezen. Gebruik daarna Gebruikers om de rol van een ander actief teamlid aan te passen. De eigen rol staat vast en iedere wijziging verschijnt in Historie.

### Profiel en voorraad

Onder Mijn profiel kan iedereen de eigen naam en foto aanpassen. De app snijdt de foto in het midden vierkant uit en maakt een JPEG van 512 × 512 pixels. De private opslag staat lezen toe voor de eigenaar en actieve beheerders met MFA. Alleen de eigenaar mag uploaden en verwijderen.

Kies onder Verbruik & voorraad eerst Verbruiken of Aanvullen en vervolgens Scan met camera. Typ de barcode in als de camera niet beschikbaar is. De app controleert het controlecijfer en zoekt eerst in de eigen voorraad. Bij een onbekend product vraagt lookup-food productgegevens op bij [Open Food Facts](https://world.openfoodfacts.org/) (ODbL). Het camerabeeld blijft op het toestel. Controleer het voorstel onder Voorraadbeheer, pas zo nodig categorie en eenheid aan en sla op. Een barcode kan bij één product horen. Gebruik bij een bestaand product Bewerken om een barcode te koppelen. Alleen bevestigde mutaties veranderen de voorraad.

### Accountfunctie

`supabase/functions/manage-users/index.ts` ondersteunt uitsluitend `list`, `invite`, `deactivate` en `reactivate`. De functie valideert de gebruiker via `getUser`, de cryptografische claims via `getClaims` en vervolgens de actuele actieve adminrol en AAL2. Pas daarna wordt de geheime client gemaakt.

De gateway gebruikt `verify_jwt=false` omdat tokenvalidatie binnen de functie plaatsvindt, ook voor moderne signing keys. Dit maakt de acties niet openbaar. De runtime levert `SUPABASE_URL`, `SUPABASE_ANON_KEY` en `SUPABASE_SERVICE_ROLE_KEY`; zet deze geheimen nooit in de frontend, repository of logs. Toegestane browser-origins staan expliciet in de functie. De uitnodigingsredirect is het productiedomein; pas deze in een afzonderlijke testdeployment aan als daar uitnodigingsmails worden getest.

De backendrol heeft alleen profiel-SELECT en UPDATE op naam/accountstatus nodig. Er is geen rolwijzigingsgrant. Deactiveren sluit datatoegang direct via RLS, ook voor bestaande tokens, en probeert nieuwe logins via een Auth-ban te blokkeren. Heractiveren heft de ban op voordat het profiel actief wordt. Adminaccounts kunnen via deze functie niet worden gewijzigd. Bij gedeeltelijke uitnodigingsfouten blijft datatoegang geblokkeerd; controleer de accountlijst voordat je heractiveert of opnieuw uitnodigt. Dit is geen uitnodigingswachtrij met automatische retries.

## Cloudflare

Worker: **`lunarhours`**, domein: **`hrs.lunarcustoms.com`**, repositoryroot: `/`.

`wrangler.jsonc` bevat `build.command = npm run build`; daardoor werkt de opgegeven deployopdracht `npx wrangler deploy` ook wanneer Cloudflare's aparte Build command leeg is. Als je een aparte buildstap instelt, gebruik `npm run build`; voorkom een onbedoelde dubbele build door dan de Wrangler-buildstap af te stemmen.

Onderstaande **Build variables** zijn op 10 december 2026 ingesteld voor productie en previews, samen met `NODE_VERSION=24` (geen uitsluitend runtime-variabelen):

| Variabele                       | Waarde                                              |
| ------------------------------- | --------------------------------------------------- |
| `VITE_SUPABASE_URL`             | `De project-URL uit het Supabase-dashboard`          |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | De actieve publishable key uit dit Supabase-project |

`lunarhours build token` is de Cloudflare-toegang voor deployment, geen Supabase-sleutel. De lokale `.env.local` staat bewust niet in Git en bereikt Cloudflare niet. Stel het buildplatform in op Node 24. Wrangler wordt door de opgegeven `npx`-deployopdracht opgehaald; verifieer de gebruikte versie in de Cloudflare-buildlog.

De SPA-fallback ondersteunt directe routes. `public/_headers` bevat CSP, bescherming tegen iframe-embedding, nosniff, referrerbeleid en no-store. Het Supabase-domein in CSP moet overeenkomen met de gebruikte omgeving. Er is geen service worker of offline cache voor persoonlijke data. Publicatie op het domein en de daar effectieve headers moeten na deployment worden gecontroleerd; een lokale Vite-build is daarvoor geen bewijs.

## Tests

- `npm test`: rekenregels, DST, volledige paginering, geld/restcenten, CSV-injectie en publieke configuratie.
- `tests/database.sql`: SQL-constraints, RLS, grants, audit, voorraad en deactivatie. De transactie eindigt met rollback. Dit simuleert claims onder PostgreSQL-rollen en vervangt geen echte Auth-tests.
- `npm run test:auth`: echte lokale Supabase Auth-gebruikers/JWT's, TOTP en gelijktijdige overlap/voorraadverzoeken.

De Auth-tests mogen uitsluitend tegen een **verse, lege, wegwerpbare lokale stack** draaien. Het script weigert andere URL's, bestaande profielen of een ontbrekende expliciete testvlag. Het gebruikt alleen een vaste lokale Docker-container voor het bootstrappen van testrollen. De gemaakte testgegevens blijven in die wegwerpstack; voer de test niet tegen een dagelijkse ontwikkelset uit.

```sh
mkdir -p .tmp
supabase status -o json > .tmp/local-status.json
LUNARHRS_TEST_DISPOSABLE=1 npm run test:auth
```

Gebruik in PowerShell `$env:LUNARHRS_TEST_DISPOSABLE='1'` voor de laatste stap. De statusfile bevat uitsluitend lokale sleutels maar is toch genegeerd; publiceer hem niet. CI start een verse stack, draait SQL- en Auth-tests en verwijdert uitsluitend die tijdelijke CI-stack. Bekijk de werkelijke CI-uitkomst; toegevoegde tests zijn niet automatisch geslaagde tests.

### Bekende grenzen

- Browsercontrole op mobiel/desktop en echte uitnodigings-/resetflows zijn nog niet afgetekend.
- De 6 Auth/concurrency-integratietests zijn geslaagd in CI met echte JWT's en TOTP. Lokaal blijft Docker niet bereikbaar.
- De volledige npm-audit in CI meldt 0 kwetsbaarheden (9 december 2026). Lokale registry-DNS is niet bereikbaar; voer na netwerkherstel `npm ci` uit om de bijgewerkte dependencies ook lokaal te gebruiken.
- Offset-paginering voorkomt de standaard rijlimiet; een export is geen bevroren maandafrekening. Maak geen gelijktijdige correcties tijdens een export die als momentopname wordt gebruikt.
- Verdeling is altijd indicatief. Geen automatische betalingen, maandafsluiting, multi-tenancy, voorraadkosten of verrekening van consumpties.

## Backup, herstel en beheer

Spreek voor ingebruikname een bewaartermijn, backupfrequentie, verantwoordelijke beheerder en toegestane herstelduur af. Activeer MFA voor GitHub-, Supabase- en Cloudflare-beheeraccounts. Beperk beheerdersrechten en update afhankelijkheden via review en tests.

Maak beveiligde databasebackups van applicatietabellen, audit, rollen/grants en Auth-gegevens met een door Supabase ondersteunde methode. Bewaar dumps versleuteld buiten de repository, met beperkte toegang. Leg ook SMTP-, redirect-, MFA- en Edge Function-configuratie vast in een beveiligd beheerregister; SQL-migraties alleen herstellen die instellingen niet. Een backup van uitsluitend `public` is geen compleet herstelplan voor Auth-accounts.

Oefen herstel in een aparte omgeving: schema en policies herstellen, Auth-identiteiten/profielkoppelingen valideren, uren- en voorraadtotalen vergelijken, toegang/MFA/herstelmails opnieuw testen en de herstelduur noteren. Wijzig signing/configuratie waar nodig zodat oude sessies geen onbedoelde toegang krijgen. Beweer niet dat backups werken zonder een uitgevoerde herstelproef.

Er is geen automatische gegevensverwijdering. Deactivateer vertrekkende teamleden en behoud noodzakelijke historie. Een verzoek tot wissen of anonimiseren vereist een vooraf afgesproken bewaarbeleid en een beheerprocedure die foreign keys en auditverplichtingen respecteert; voer geen losse verwijdering van accounts uit.

