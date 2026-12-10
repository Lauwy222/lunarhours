# Ontwikkelen en hervatten in Codex Cloud

Werk vanuit epic #25 in de bestaande checkout `/workspace/lunarhours`. De cloudconfiguratie installeert de npm-lockfile onder Node 24 en Supabase CLI 2.114.0. De startinstructies in de omgeving verzorgen de lokale Docker-instellingen en de verbinding met Vite. De frontend hoort op poort 5173, de lokale Auth-API op 54321 en de lokale testmailbox op 54324.

## Begin van een taak

1. Controleer in de actuele Codex-modelkiezer het krachtigste beschikbare codingmodel en de ingestelde reasoning effort. Leg beide vast bij het checkpoint. Volgens #26 is High het minimum en heeft Extra High de voorkeur. Pauzeer wanneer de vereiste instelling ontbreekt. Dit geldt ook voor de onafhankelijke review.
2. Lees `AGENTS.md`, `VOORTGANG.md`, het issue en de afhankelijke issues. Controleer de werkboom en bekijk bestaande branches, open PR's en actieve taken voor hetzelfde issue. Hervat een bestaande taak als die het issue al behandelt. Gebruik per issue één branch en één PR.
3. Draai `npm run check` en de relevante SQL-, Auth- en browsercontroles. De SQL- en Auth-suites verwachten een verse wegwerpdatabase. Gebruik bestaande testgegevens alleen voor controles die daarop zijn ingericht.
4. Houd het issue open tot de acceptatie is geverifieerd. Leg ontbrekende omgevingen, mislukte checks en de eerstvolgende handeling vast. Laat wijzigingen en geslaagde CI onafhankelijk beoordelen vóór een merge.

## Checkpoint en herstel

Leg in `VOORTGANG.md` het issuenummer, de branch, de laatst geteste commit, testresultaten en de eerstvolgende handeling vast. Bewaar toegestaan werk op de featurebranch. Gebruik de bestaande concept-PR als verwijzing vanaf een nieuwe taakomgeving. Deel uitsluitend synthetische testresultaten.

Controleer na een onderbreking de lokale en gepubliceerde toestand. Vervang BRANCH door de naam uit het checkpoint:

```sh
git status --short --branch
git ls-remote origin refs/heads/BRANCH
gh pr list --head BRANCH --state all --json number,state,headRefOid
```

Open dezelfde branch als de werkboom dit toelaat. Vergelijk `git rev-parse HEAD` met de geteste commit en de PR-head. Onderzoek afwijkingen en behoud lokaal werk. Wacht bij een lopende CI-run op de bestaande run. Lees bij een mislukte run de eerste relevante fout en test de correctie. Bij een open review blijft de volgende handeling het verwerken van die review. Na een merge bepaal je het volgende beschikbare issue vanuit #25.

Bij een limietstop toon je het checkpoint en controleer je de door het platform gerapporteerde korte én wekelijkse limiet. Hervat wanneer beide beschikbaar zijn. Deze omgeving heeft geen aantoonbaar geteste native planning of automatische hervatting na een limietreset. De eigenaar kan dan dezelfde taak hervatten of vanuit het gepubliceerde checkpoint een nieuwe Cloud-taak starten. Een verlopen omgeving vereist opnieuw opstarten van diensten en opnieuw controleren van de branch. Een automatische modelverlaging of een betaalde reset valt buiten deze workflow.

Op 10 december identificeerde de runtime het actieve model als GPT-6.2 Astra en bevestigde de gebruiker High in de modelkiezer. In dezelfde sessie is een handmatige hervatting geoefend met issue #3. De branch kwam overeen met remote commit `5b55b14` en de zoekopdracht vond precies één open PR, #27. Een daadwerkelijke quotastop en native auto-resume zijn nog niet geverifieerd.
