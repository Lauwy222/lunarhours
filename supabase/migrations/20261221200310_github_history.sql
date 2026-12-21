-- Group the main history through #47. A historical GitHub date is not a mail event.
-- No insert or update here may enqueue messages for these historical commits.
create table private.github_history (
  head text primary key check(head ~ '^[0-9a-f]{40}$'),
  github_pr integer unique check(github_pr>0),
  integrated timestamptz not null,
  title text not null,
  changes text[] not null,
  commits jsonb not null check(jsonb_array_length(commits)>0 and commits->0->>'sha'=head)
);
alter table private.github_history enable row level security;
revoke all on private.github_history from public,anon,authenticated,service_role;

insert into private.github_history(head,github_pr,integrated,title,changes,commits) values
 ('231ebf55ac901f44796b435dbef731e9bc5d3798', 47, '2026-12-21T19:51:02Z', 'Teamupdates en ChatGPT',
  array['In het portaal staat de updategeschiedenis. Na publicatie volgt een mail aan het team. Beheerders kunnen ChatGPT leestoegang geven.'],
  '[{"sha":"231ebf55ac901f44796b435dbef731e9bc5d3798","time":"2026-12-21T19:51:02Z","summary":"Teammails, een persoonlijk updateoverzicht en leestoegang vanuit ChatGPT toegevoegd."}]'::jsonb),
 ('9c38e2ff209a1d86602bd932c73194c0bb751a49', 46, '2026-12-21T19:24:18Z', 'Samen aan dezelfde checklist werken',
  array['Vink bij Werkorders meerdere collega’s aan onder Toewijzen aan. Iedereen ziet dezelfde voortgang in Mijn taken.',
        'Bewaar je checklist als sjabloon of begin met de acht stappen voor een sterrenhemel. Elke nieuwe order begint met lege vinkjes.'],
  '[{"sha":"9c38e2ff209a1d86602bd932c73194c0bb751a49","time":"2026-12-21T19:24:18Z","summary":"Meerdere collega’s kunnen dezelfde taak afvinken en beheerders kunnen checklists als sjabloon bewaren."}]'::jsonb),
 ('0df1ddbe5e6a882a651a33b16c76f61fe850358c', 45, '2026-12-21T19:16:37Z', 'Eén klantbezoek over meerdere werkdagen',
  array['Plan per dag een aparte taak en bezetting. De klant krijgt één periode voor brengen en ophalen. Op de afspraakkaart zie je meteen wie komt en hoe laat.',
        'Rond een werkdag apart af. Op de laatste dag sluit je ook de werkorder. Heropenen kan op dezelfde plek.',
        'Klantmails toont de verzendstatus, geschiedenis en de optie om opnieuw te mailen. De voorbeeldknoppen en mailtest zijn verwijderd.'],
  '[{"sha":"0df1ddbe5e6a882a651a33b16c76f61fe850358c","time":"2026-12-21T19:16:36Z","summary":"Meerdaagse klantbezoeken, afronden, aanwezigheid en mailgeschiedenis samengebracht in de agenda."}]'::jsonb),
 ('89b33aac4acf82363abb94e0e597ca6b50767b9d', 44, '2026-12-16T00:05:28Z', 'Beschikbaarheid opvragen per mail',
  array['Vraag bij een afspraak of collega’s beschikbaar zijn. Je kunt ook alleen de mensen benaderen die nog niet hebben gereageerd.',
        'De mail opent de juiste shift, ook na inloggen. De toenmalige voorbeelden van klantmails kregen de Lunar-opmaak.'],
  '[{"sha":"89b33aac4acf82363abb94e0e597ca6b50767b9d","time":"2026-12-16T00:05:27Z","summary":"Beschikbaarheid opvragen per mail en de weergave van de toenmalige mailvoorbeelden hersteld."}]'::jsonb),
 ('20efec8260a09e05f50681c483c413425e08221f', 43, '2026-12-14T19:54:06Z', 'Zien wie een uitnodiging nog moet accepteren',
  array['Bij Gebruikers zie je of een uitnodiging nog openstaat. Je kunt een nieuwe link maken en ziet duidelijker wanneer het aanmaken van een account al gelukt is.'],
  '[{"sha":"20efec8260a09e05f50681c483c413425e08221f","time":"2026-12-14T19:54:05Z","summary":"Open uitnodigingen zichtbaar gemaakt met de mogelijkheid om een nieuwe link te maken."}]'::jsonb),
 ('42b4e438d3692e67cdc4b12c9cd63eab1d4ae6dc', 42, '2026-12-14T19:32:43Z', 'Uren kopiëren en een heel team inboeken',
  array['Neem bij Uren toevoegen een eerder werkmoment over. Beheerders kunnen dezelfde uren voor meerdere mensen tegelijk boeken. Bij overlap wordt de groep niet gedeeltelijk opgeslagen.',
        'Beheerders kunnen ook een persoonlijke uitnodigingslink delen. Foutmeldingen zijn te sluiten en gegevens laden opnieuw zodra de verbinding terug is.'],
  '[{"sha":"42b4e438d3692e67cdc4b12c9cd63eab1d4ae6dc","time":"2026-12-14T19:32:42Z","summary":"Eenmalige uitnodigingslinks, uren kopiëren en meerdere collega’s tegelijk inboeken toegevoegd."}]'::jsonb),
 ('68a6c706588460d3fa2190c45c07cf1b4fa2e23a', 41, '2026-12-14T19:23:21Z', 'Wijzigingsverzoeken weer zichtbaar',
  array['Een fout bij het ophalen van open klantverzoeken veroorzaakte een terugkerende verbindingsmelding. De agenda kan deze verzoeken weer tonen.'],
  '[{"sha":"68a6c706588460d3fa2190c45c07cf1b4fa2e23a","time":"2026-12-14T19:23:21Z","summary":"De terugkerende fout bij openstaande wijzigingsverzoeken verholpen."}]'::jsonb),
 ('73676eeb9f600c19b0568e3f9c2ed5d84c1328db', 40, '2026-12-14T13:08:11Z', 'Facturen en offertes per klant uit Moneybird',
  array['Kies een document uit het klantenbestand. Bij een factuur kun je ook de verkoopprijs overnemen.',
        'Bij het importeren van een contact worden voor- en achternaam samen ingevuld.'],
  '[{"sha":"73676eeb9f600c19b0568e3f9c2ed5d84c1328db","time":"2026-12-14T13:08:10Z","summary":"Moneybird-documenten per klant tonen, volledige namen importeren en factuurbedragen overnemen."}]'::jsonb),
 ('20109d3aa7eac06a0a165ef694eb547847d25ae1', 39, '2026-12-14T12:50:37Z', 'Een afspraak maakt meteen een werkorder',
  array['De agenda en de werkorder delen de werkzaamheden. Je kunt de opdracht aanpassen met behoud van de afgesproken tijd en de reacties van collega’s.',
        'Klanten krijgen een week en een dag van tevoren om 10.00 uur een herinnering. Via een persoonlijke link kunnen ze een wijziging voorstellen. Een beheerder beoordeelt het verzoek.',
        'Bij de werkorder kun je offertes en facturen als pdf bewaren of uit Moneybird halen.'],
  '[{"sha":"20109d3aa7eac06a0a165ef694eb547847d25ae1","time":"2026-12-14T12:50:36Z","summary":"De koppeling van afspraken, werkorders, wijzigingsverzoeken en documenten samengevoegd."},{"sha":"7a5392171c3bb5a2d4b2981ced9988175934db21","time":"2026-12-14T12:48:11Z","summary":"Contactgegevens en verkoopbedragen gecontroleerd overnemen uit Moneybird."},{"sha":"c43d63a88270acda9fb277e1c7651f9b229cd8c9","time":"2026-12-14T12:45:26Z","summary":"Bij een probleem met de mailaanmelding werd duidelijker aangegeven wat er misging."},{"sha":"9f992ad6cf0f154919294bb0ba3b9129e18245f4","time":"2026-12-14T12:43:24Z","summary":"Agenda en werkorder gekoppeld, met klantverzoeken, herinneringen en offerte- en factuurdocumenten."},{"sha":"9cc2ead7e4a7b481d3997ccfd4afda87ca2668f7","time":"2026-12-14T12:33:18Z","summary":"De inhoud van klantmails gecontroleerd zonder verzending en de klanttekst zichtbaar gemaakt in de werkorder."},{"sha":"06ebee15c0b3b24da50e47f88904b1e58f6bbd91","time":"2026-12-14T12:28:24Z","summary":"De automatische werkorder, afspraaklinks en toegangsrechten voor documenten getest."}]'::jsonb),
 ('2726068d12090335c7811a88b27cdc667a50a923', 38, '2026-12-13T21:04:20Z', 'Inklokken, taken verdelen en de inkoop plannen',
  array['Start de prikklok bij een klus en pauzeer of hervat de tijd. Persoonlijke opdrachten vind je onder Taken.',
        'Beheerders kunnen per order het resultaat bekijken en bij Inkoop leveranciers en minimumvoorraden vastleggen.'],
  '[{"sha":"2726068d12090335c7811a88b27cdc667a50a923","time":"2026-12-13T21:04:20Z","summary":"De prikklok, orderresultaten, inkoop en persoonlijke taken samengevoegd."},{"sha":"1a07e708df43218669e0825b59ca2be21f7096f3","time":"2026-12-13T21:02:19Z","summary":"De schermen voor de prikklok, financiën, inkopen en taakverdeling toegevoegd."},{"sha":"df07a2c040ace677cf07a0def65810e971883826","time":"2026-12-13T20:58:41Z","summary":"Het registreren van tijd, kosten, inkoop en taaktoewijzing met testaccounts gecontroleerd."}]'::jsonb),
 ('16a8d02503f2825381bfc417e8ac3eead46d5f97', 37, '2026-12-13T20:55:25Z', 'Passkeys op je eigen telefoon gebruiken',
  array['Bij het aanmelden kunnen opgeslagen passkeys ook via automatisch invullen worden aangeboden. Een nieuwe passkey kun je op je eigen toestel registreren.'],
  '[{"sha":"16a8d02503f2825381bfc417e8ac3eead46d5f97","time":"2026-12-13T20:55:24Z","summary":"De aanmeldopties voor passkeys op de telefoon bijgewerkt."},{"sha":"ac3cc58c0da7b2d02e77445522498883973182d4","time":"2026-12-13T20:52:15Z","summary":"Automatisch invullen en passkeys op het eigen apparaat ondersteund."}]'::jsonb),
 ('9bb682e1a203e190deaeee5bdacd3acc685d5376', 36, '2026-12-13T20:02:40Z', 'Werkorders voor klantauto’s en interne klussen',
  array['Bundel planning, verantwoordelijke, checklist, foto’s, uren en materialen per werkorder. Je kunt ook een interne klus zonder klant aanmaken.',
        'Alleen bevoegde collega’s zien de order en de foto’s. Bedragen zijn afgeschermd voor teamleden.'],
  '[{"sha":"9bb682e1a203e190deaeee5bdacd3acc685d5376","time":"2026-12-13T20:02:40Z","summary":"Werkorders voor klantauto’s en interne projecten ingevoerd."},{"sha":"61ded502b5683a8153551f94a842e639516ad260","time":"2026-12-13T20:00:28Z","summary":"Taken, privéfoto’s, planning en uren aan werkorders gekoppeld."},{"sha":"491d810ab0bdff609ef7d514dcc91d7b7caddaac","time":"2026-12-13T19:54:29Z","summary":"De toegangsrechten voor werkorders, uren, afspraken en privéfoto’s gecontroleerd."}]'::jsonb),
 ('6f3d8d988a27a68df1148062968c8c0ecf881522', 35, '2026-12-13T19:40:30Z', 'Een klant kan meerdere auto’s hebben',
  array['Voeg bij een nieuwe klant direct de eerste auto toe. Zoek via het kenteken onder meer merk, model, carrosserie en datum van eerste toelating op bij de RDW.',
        'Leg uitvoering, interieurkleur, dak en andere opties vast. Bij één auto selecteert de agenda die automatisch.'],
  '[{"sha":"6f3d8d988a27a68df1148062968c8c0ecf881522","time":"2026-12-13T19:40:29Z","summary":"Kentekencontrole en voertuigopties in het klantdossier samengebracht."},{"sha":"66471213b7bd188b963b8caba499cd7e79601873","time":"2026-12-13T19:38:17Z","summary":"Voorkomen dat de laatste actieve auto van een klant wordt gearchiveerd."},{"sha":"fc97e7687be911787930b4222f3d00bf5b2021fa","time":"2026-12-12T16:48:45Z","summary":"De eerste auto meteen bij de klant opslaan en het kenteken opzoeken bij de RDW."}]'::jsonb),
 ('501dedd335501bdb99bc102d4adaf264dd1be273', 34, '2026-12-12T16:28:16Z', 'Klant, voertuig en garagevoorraad bij de afspraak',
  array['Open vanuit de agenda het klantdossier en de voertuiggegevens. Reserveer vooraf materialen en boek na afloop wat werkelijk is verbruikt.',
        'De scanner en artikelgroepen zijn ingericht op werkplaatsmaterialen zoals fibers en modules. Dit vervangt de eerdere indeling voor eten en drinken.',
        'Via Mijn profiel kun je je e-mailadres en wachtwoord aanpassen.'],
  '[{"sha":"501dedd335501bdb99bc102d4adaf264dd1be273","time":"2026-12-12T16:28:15Z","summary":"Klanten, voertuigen en materialen samengebracht in de agenda."},{"sha":"0e8021e9da6a194467fdbcaa688ea87fba4afa2d","time":"2026-12-12T16:25:44Z","summary":"Uitnodigingsfouten verduidelijkt en het uitnodigen van meerdere teamleden getest."},{"sha":"085f27f27689cff566d14359a423f46fb3f86c9e","time":"2026-12-12T16:19:02Z","summary":"De voorraad ingericht voor garageartikelen, met artikelgroepen, scannen en verbruik."},{"sha":"34282d862f79ef62ed70af3f1734d9ca51fc0dc2","time":"2026-12-12T16:13:43Z","summary":"Zoeken naar voertuigen en opnieuw boeken na verbindingsverlies verbeterd."},{"sha":"db2d2d90a45b0deb20d6357e3e4b3d30e26a9f49","time":"2026-12-12T16:11:11Z","summary":"Klanten en auto’s selecteerbaar gemaakt en instellingen voor het eigen account toegevoegd."},{"sha":"7617c5073ce1f5d4a294513d7b641584e8c03195","time":"2026-12-12T16:05:52Z","summary":"Reserveringen en materiaalverbruik gekoppeld aan de juiste afspraak, klant en auto."}]'::jsonb),
 ('d63ac9952e9b4e53d0d7881e115316df775c1296', 33, '2026-12-12T15:56:53Z', 'Agenda en beschikbaarheid per shift',
  array['Blader per dag, week of maand door de afspraken. Kies Aanwezig, Misschien of Afwezig en vul in welk deel van de shift je kunt werken.',
        'Uitnodigingen en veranderingen verschijnen in het portaal. Je eigen planning staat ook in het weekoverzicht.'],
  '[{"sha":"d63ac9952e9b4e53d0d7881e115316df775c1296","time":"2026-12-12T15:56:52Z","summary":"De agenda met klantafspraken en beschikbaarheid in het portaal opgenomen."},{"sha":"fd7e1f375a88c0a649cd3da78495528b774b5a7e","time":"2026-12-12T15:54:40Z","summary":"Dag-, week- en maandweergave en een persoonlijke weekplanning toegevoegd."},{"sha":"10ea108e0c512b2f54e93901f6692a8d087b44d9","time":"2026-12-12T15:47:10Z","summary":"Controles toegevoegd om te voorkomen dat gelijktijdige wijzigingen elkaar overschrijven."}]'::jsonb),
 ('a49bdb9951ee7b68b21c9a890486a7d723493aae', 32, '2026-12-11T22:43:06Z', 'Je profiel openen via je naam',
  array['Klik op je naam of foto om je profiel te openen. Daar kun je passkeys toevoegen en beheren. Voor beheerders blijft de extra inlogcontrole gelden.'],
  '[{"sha":"a49bdb9951ee7b68b21c9a890486a7d723493aae","time":"2026-12-11T22:43:05Z","summary":"De profielpagina en passkeys in de navigatie opgenomen."},{"sha":"75bf52367282254e5cfb776e370c4110a234e713","time":"2026-12-11T22:39:27Z","summary":"Mijn profiel bereikbaar gemaakt via de eigen naam en het beheer van passkeys toegevoegd."}]'::jsonb),
 ('9e151158eeddd388c115c576a07f4c70be9ffeeb', 31, '2026-12-11T22:22:36Z', 'Rolbeheer, profielfoto’s en mobiel scannen',
  array['Beheerders kunnen de rollen Administrator en Teamlid beheren. Je kunt je eigen naam en afgeschermde profielfoto wijzigen.',
        'De eerste mobiele scanner herkende barcodes en productgroepen voor eten en drinken. Later is deze omgebouwd voor de garagevoorraad.'],
  '[{"sha":"9e151158eeddd388c115c576a07f4c70be9ffeeb","time":"2026-12-11T22:22:35Z","summary":"Rolbeheer, afgeschermde profielfoto’s en de eerste streepjescodescanner samengebracht."},{"sha":"321cbfeeb55f375c740822ba188d64eedf410b25","time":"2026-12-11T22:20:36Z","summary":"Voorbeeldversies van het portaal beschikbaar gemaakt voor controles vóór publicatie."},{"sha":"efde1e903d94f3b9c7cb5a7a0599418e3213df92","time":"2026-12-11T22:17:52Z","summary":"Het herkennen van streepjescodes op afbeeldingen en productgroepen getest."},{"sha":"390552b860ddf92e20ed44a48bccfd71fc69975e","time":"2026-12-11T22:14:41Z","summary":"Rolwijzigingen en fotoafscherming gecontroleerd en scannen op mobiel verbeterd."}]'::jsonb),
 ('54f5276a437fb1b5e21239f57af370259e01f309', null, '2026-12-10T15:55:03Z', 'Eerste uitbreiding voor profielen en voorraad',
  array['De eerste functies voor rollen, namen en foto’s zijn samengebracht met de bestaande urenregistratie. Ook het opzoeken van artikelen via een barcode is voorbereid.'],
  '[{"sha":"54f5276a437fb1b5e21239f57af370259e01f309","time":"2026-12-10T15:55:03Z","summary":"De eerste online versie en het werk aan rollen, profielen en scannen samengevoegd."},{"sha":"a2bc3c3e42faaff35afdfc2e4746b05217eae988","time":"2026-12-10T15:53:12Z","summary":"Rollen, profielnamen, foto’s en het opzoeken van artikelen via een streepjescode toegevoegd."}]'::jsonb),
 ('5aa8c13504626169350c3ce13ada860ce4a465ee', null, '2026-12-10T11:33:10Z', 'Het portaal staat online',
  array['De eerste publicatie via Cloudflare is gecontroleerd en de resterende instellingen voor inloggen zijn vastgelegd.'],
  '[{"sha":"5aa8c13504626169350c3ce13ada860ce4a465ee","time":"2026-12-10T11:33:10Z","summary":"De geslaagde publicatie via Cloudflare en de resterende instellingen voor inloggen vastgelegd."}]'::jsonb),
 ('f93c0b194012b69111464524cf7e3b5b985a7b88', 1, '2026-12-10T11:27:23Z', 'Toegang op uitnodiging en de eerste beheerdersrol',
  array['Inloggen per e-mail is beschikbaar voor toegelaten accounts. Vrije registratie is afgesloten en het eerste beheerdersaccount is geactiveerd.',
        'De toegangsrechten, softwareonderdelen en het terugdraaien van eerdere voorraadboekingen zijn gecontroleerd.'],
  '[{"sha":"f93c0b194012b69111464524cf7e3b5b985a7b88","time":"2026-12-10T11:27:22Z","summary":"De gecontroleerde eerste versie van het portaal samengevoegd voor ingebruikname."},{"sha":"8d83eff4562e574b205aa45dcc5f399f8f2b098c","time":"2026-12-10T11:09:29Z","summary":"De voortgang van het instellen van beheerdersrechten bijgewerkt."},{"sha":"8ede8d869195a73923e1b74e63ac4e45c3ec1fc5","time":"2026-12-10T11:09:22Z","summary":"De activering van het eerste beheerdersaccount gecontroleerd."},{"sha":"cd5c86127a25f2e03ffcd8010f81c483d99389ac","time":"2026-12-09T22:15:39Z","summary":"De voorbereiding van het eerste beheerdersaccount en de resterende aanmeldstappen vastgelegd."},{"sha":"49c581a127abecbcf9ea67aa0056c23a3f2d065e","time":"2026-12-09T22:12:56Z","summary":"De resultaten van de eerste controles en de openstaande stappen voor ingebruikname vastgelegd."},{"sha":"9636279425af546e76073fb15ba99fe68d85bd73","time":"2026-12-09T22:08:24Z","summary":"Softwareonderdelen bijgewerkt en het terugdraaien van eerdere voorraadboekingen gecontroleerd."},{"sha":"1f428c9870226ccd1174650426c012e090bfd8d8","time":"2026-12-09T22:06:06Z","summary":"Ook het bouwgereedschap meegenomen in de beveiligingsupdates."},{"sha":"33687c3c54452ec1ce4b40da6fb2e148dc2d946e","time":"2026-12-09T22:05:07Z","summary":"Inloggen per e-mail behouden en vrije registratie uitgeschakeld."},{"sha":"402c7268b6e9dcecaa729d2c1142c82ea61ec046","time":"2026-12-09T22:03:57Z","summary":"Updates van gebruikte softwareonderdelen in een aparte testomgeving voorbereid."},{"sha":"5f3a1f480f6883ad0bcd3046419e1bf94e30987f","time":"2026-12-09T22:00:55Z","summary":"De eerste versie gecontroleerd met geïsoleerde inlog- en toegangstests."}]'::jsonb),
 ('a7aa7db6e9fd32d5e74e54ae871925f2da2563a5', null, '2026-12-08T23:24:59Z', 'De eerste versie van Lunar Hours',
  array['De basis voor uren registreren, het teamoverzicht, de verdeling en voorraadbeheer is gebouwd.',
        'Inloggen, wachtwoordherstel en extra verificatie voor beheerders zijn toegevoegd. Ook de berekening van uren en het exporteren naar CSV zijn getest.'],
  '[{"sha":"a7aa7db6e9fd32d5e74e54ae871925f2da2563a5","time":"2026-12-08T23:24:59Z","summary":"Eerste versie van de urenregistratie, teamrapporten, verdeling, voorraad en beheer gebouwd."}]'::jsonb);

alter table private.platform_updates add column github_pr integer unique check(github_pr>0);
update private.platform_updates set github_pr=47 where version='2026-12-21.1';

-- Retain the protected feed, its original timestamps and all existing mail totals.
alter function private.platform_feed() rename to platform_feed_before_history;
revoke all on function private.platform_feed_before_history() from public,anon,authenticated,service_role;
create function private.platform_feed() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare current_feed jsonb;
begin
 current_feed:=private.platform_feed_before_history();
 return (select coalesce(jsonb_agg(item order by stamp desc,item->>'version' desc),'[]'::jsonb)
   from (
     select p.published as stamp, live.value||jsonb_build_object('github_pr',p.github_pr,
       'archived',false,'commits',coalesce(h.commits,'[]'::jsonb)) as item
     from jsonb_array_elements(current_feed) live
     join private.platform_updates p on p.version=live.value->>'version'
     left join private.github_history h on h.github_pr=p.github_pr
     union all
     select h.integrated, jsonb_build_object('version','github-'||h.head,'github_pr',h.github_pr,
       'archived',true,'title',h.title,'changes',h.changes,'published',h.integrated,'commits',h.commits)
     from private.github_history h where not exists(
       select from private.platform_updates p where p.github_pr=h.github_pr and p.published is not null)
   ) feed);
end $$;
revoke all on function private.platform_feed() from public,anon,authenticated,service_role;
grant execute on function private.platform_feed() to authenticated;
create or replace function public.platform_feed() returns jsonb language sql stable security invoker set search_path='' as $$
 select private.platform_feed();
$$;

insert into private.platform_updates(version,github_pr,title,changes) values
('2026-12-21.2',48,'De volledige geschiedenis van Lunar Hours',array[
 'Onder Updates kun je nu terugkijken tot de eerste versie van 9 december. Je vindt er onder meer de start van de urenregistratie, de garagevoorraad, afspraken en werkorders.',
 'Zoek op een onderwerp zoals passkeys of Moneybird, of kies een datum. Onder elke oudere update vind je de bijbehorende GitHub-wijzigingen in het Nederlands.',
 'Je ontvangt één bericht over het nieuwe archief. De oude updates worden niet opnieuw gemaild.'
]);
