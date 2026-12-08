# LUNARHRS — voortgang en overdracht

Laatst bijgewerkt: 2026-12-08 (Europe/Amsterdam).

## Actuele opdracht

Start bouw LUNARHRS volgens Urenregistratie_AI_bouwspecificatie_v1.1.md. Gebruiker gaf opdracht: start.

## Lopend checkpoint - bouw gestart

- Specificatie volledig gelezen (213 regels) uit bestand libfile_9891ceedc6708191959e2fcd4b99a066.
- Stack: React/TypeScript/Vite, Supabase Auth/PostgreSQL/RLS, een Edge Function, Cloudflare static assets.
- Scope: eigen uren, categorieen, admin MFA, audit, teamrapportage/CSV, maandgewichten/restcenten, voorraad met atomaire mutaties en tegenboekingen.
- Eerstvolgende actie: projectbasis en SQL opzetten; databasebeveiliging testen voor schermen aansluiten.
- Supabase-project contact@lunarcustoms.com (tgtxmuhrpdbsiimcphro, eu-west-1) door gebruiker bevestigd voor schema-installatie. Geen bestaande tabellen of Auth-accounts bij inspectie.
- Cloudflare Worker door gebruiker aangemaakt: lunarhours; domein hrs.lunarcustoms.com; deploy npx wrangler deploy; root /. Wrangler bouwt vooraf met npm run build.
- Node 24.11.0, npm 11.18.0, Python 3.12 beschikbaar. Docker geinstalleerd maar daemon niet gestart. npm registrybereikbaarheid wordt onderzocht.
- Eerdere stand hieronder betreft de eerste notulistenopdracht en wordt vervangen bij volgende overdracht.

## Huidige stand

- Afgerond: `AGENTS.md` bevat de verplichte notulistenrol en afspraken voor regelmatige checkpoints en overdracht.
- Afgerond: dit voortgangsbestand is aangemaakt als blijvend projectgeheugen.
- Bij eerste inspectie bevatte de werkmap alleen `.git`; er waren geen projectbestanden en de branch `main` had nog geen commits.
- Git-remote: `origin` verwijst naar `https://github.com/Lauwy222/lunarhours.git`.
- Er is in deze sessie geen applicatie gebouwd, geen commit gemaakt en niets gepusht of uitgerold.

## Hervatpunt

1. Lees `AGENTS.md` en dit bestand.
2. Controleer de huidige bestanden en `git status --short`; bestanden kunnen na dit checkpoint gewijzigd zijn.
3. De notulistenopdracht is afgerond. Volg de volgende gebruikersopdracht; er staat nog geen concrete bouwopdracht open in deze sessie.
4. Als de gebruiker wil beginnen met bouwen: lees eerst de actuele bouwspecificatie en leg de afgesproken eerste bouwstap hier vast.

## Besluiten en afspraken

- De uitvoerende agent houdt zelf de notulen bij; er draait geen aparte permanente notulist op de achtergrond.
- Checkpoints worden tijdens het werk geschreven, niet pas wanneer tokens bijna op zijn.
- Projectbestanden en dit log horen bij de bestaande Git-repository.
- Dit bestand bewaart voldoende context om verder te werken, geen volledig gesprek en geen geheimen.

## Actief werk en blokkades

- Geen actieve implementatie of lopende processen.
- Geen blokkade voor de huidige opdracht.

## Verificatie

- Werkmap en Git-remote geïnspecteerd; lege beginstand bevestigd.
- `rg` is niet beschikbaar in deze omgeving; gebruik zo nodig PowerShell `Get-ChildItem` en `Select-String` voor zoekacties.
- Alleen documentatie gewijzigd; geen applicatietests van toepassing.

## Chronologisch log

### 2026-12-08 — Notulist toegevoegd

- Verzoek: voortgang bewaren om na een tokenlimiet te weten waar verder te gaan.
- Toegevoegd: `AGENTS.md` en `VOORTGANG.md`.
- Resultaat: vaste werkwijze voor sessiestart, tussentijdse checkpoints en overdracht.
- Volgende actie: volgende concrete gebruikersopdracht verwerken.

## Checkpointformaat voor vervolgwerk

Gebruik bij betekenisvolle stappen een korte vermelding met:

- Datum en stap.
- Opdracht en status: afgerond / bezig / gepland / geblokkeerd.
- Gewijzigde bestanden en relevante besluiten met reden.
- Uitgevoerde controles en hun resultaat, inclusief wat nog niet is getest.
- Open punten, eventuele lopende processen en eerstvolgende concrete actie.
