# FM Assistent

Website bij je Football Manager 27-save: **Team**, **Selectie**, **Scouting** en **Competitie**.
Next.js + Supabase, net als het Garmin-dashboard.

## Onderdelen

- `sync/fm_sync.py`: leest je saves met [fmsave](https://github.com/rhiever/fmsave) en zet de data in Supabase.
  Het script leest altijd een kopie van de save en schrijft nooit in je games-map.
- `app/`: de website. Rekenregels staan in `lib/scoring.ts` (met tests).
- `supabase/migrations/`: het databaseschema (tabellen `fm_*`, RLS aan, alleen de server kan erbij).

## Starten (alleen op deze pc)

Dubbelklik de snelkoppeling **FM Assistent** op het bureaublad. De sync en de website starten
onzichtbaar op de achtergrond (geen vensters); rechtsonder verschijnt een melding en de browser gaat
vanzelf open op http://127.0.0.1:3000 zodra de site klaar is. Draait alles al, dan gaat alleen de
browser open; nog een keer dubbelklikken is dus veilig. Stoppen: de knop **Stop** in de site, of dubbelklik
`stop-fm.cmd`. Uitvoer en foutmeldingen staan in `logs/sync.log` en `logs/website.log`; start de
website niet, dan verschijnt een melding met die plek. Met `FM_LOCAL_ONLY=1` in `.env.local` is er geen inlog
nodig: de site luistert alleen op 127.0.0.1 en weigert verzoeken van andere adressen. Op Vercel
werkt die modus nooit; daar geldt de gewone inloglink.

De website draait in **productiemodus** (`next build` + `next start`): pagina's laden in ~0,2 s. Het script
bouwt alleen opnieuw (~30 s) als er sinds de laatste build iets in `app/`, `lib/`, `public/` of de config
veranderde. Na een codewijziging: dubbelklik "FM Assistent" weer, dan start de site opnieuw met de nieuwe versie.
`start-fm.cmd dev` start de ontwikkelmodus met hot reload (veel langzamer, alleen voor het aanpassen van code).

## Snelheid

- Alle data van een sync (selectie, clubs, competities, spelers van rivalen) en de analyse zelf staan in een
  geheugencache in `lib/fm.ts`, met `sync_id` in de sleutel. Een sync is onveranderlijk, dus die cache raakt
  nooit verouderd; een nieuwe sync krijgt vanzelf nieuwe sleutels. Alleen de scoutingrapporten (die je zelf
  toevoegt) worden bij elk bezoek opgehaald.
- Tabellen sorteren en filteren in de browser (`app/(main)/data-table.tsx`), zonder nieuw verzoek naar de server.
- Opmaak van tabelcellen staat in `globals.css` (`.dt`), niet op elke cel: scheelt veel HTML.

## Sync los draaien

Eenmalig: `sync/.env` aanmaken op basis van `sync/.env.example`.

```
cd fm-assistent/sync
uv run fm_sync.py watch     # blijft draaien en synct elke nieuwe save (of dubbelklik start-sync.cmd)
uv run fm_sync.py once      # alle carrières één keer
```

Een save inlezen kost ongeveer een minuut, het uploaden ~20 seconden. De site schakelt pas om als
alles binnen is.

## Website lokaal

`.env.local` met `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
`SUPABASE_SECRET_KEY`, `ALLOWED_EMAIL` en `AI_GATEWAY_API_KEY` (voor het uitlezen van screenshots).

```
npm install
npm run dev
npm test        # rekenregels
```

## Schermen

- **Team**: je tactiek uit de save op het veld, met en zonder bal. Je eigen opstelling, je beste elf en je elf over
  drie jaar. Klik op een plek voor de ranglijst en de reden. Daaronder je beste bank en speeltijd (`lib/bench.ts`) en aandachtspunten (`lib/signals.ts`).
- **Selectie**: elke speler met zijn score per rol, zijn maximum (PA) als schuiflijn en of hij nog groeit of vastzit. Filter op rol, sorteer, klap uit.
- **Scouting**: wie je eerst moet vervangen (`lib/replace.ts`), en welke gescoute speler nu en over 3 jaar het beste is
  voor je elf. Filter de lijst op positie. Plak een screenshot, controleer wat er gelezen is, sla op. Oordeel tegenover je eigen
  basisspeler (`lib/verdict.ts`), shortlist en notities.
- **Transferplan** (`/plan`): wie weg, wie erbij, en wat dat doet met je elf en je salarisruimte (`lib/plan.ts`).
- **Competitie**: alle clubs in jouw tactiek, op sterkte.
- **Vergelijk** (`/vergelijk`) en **spelersprofiel** (`/speler/<uid>`): via een speler. Elke sync en elke scan legt een
  meting vast in `fm_player_history`; scores worden bij het tonen uitgerekend.

Keuzes in de kop (tactiek, focus) en zelf gekozen rollen staan bij de save in `fm_saves.settings`.

## Hoe er gerekend wordt

Zie [docs/scoring.md](docs/scoring.md), met bronnen en wat er onzeker aan is. Het ontwerp staat in
[docs/ontwerp-2026-12-22.md](docs/ontwerp-2026-12-22.md).
