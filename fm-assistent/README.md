# FM Assistent

Website bij je Football Manager 27-save: **Selectie**, **Competitie** en **Scouting**.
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
browser open; nog een keer dubbelklikken is dus veilig. Stoppen: snelkoppeling **FM Assistent stoppen**
(`stop-fm.ps1`). Uitvoer en foutmeldingen staan in `logs/sync.log` en `logs/website.log`; start de
website niet, dan verschijnt een melding met die plek. Met `FM_LOCAL_ONLY=1` in `.env.local` is er geen inlog
nodig: de site luistert alleen op 127.0.0.1 en weigert verzoeken van andere adressen. Op Vercel
werkt die modus nooit; daar geldt de gewone inloglink.

De website draait in **productiemodus** (`next build` + `next start`): pagina's laden in ~0,2 s. Het script
bouwt alleen opnieuw (~30 s) als er sinds de laatste build iets in `app/`, `lib/`, `public/` of de config
veranderde. Na een codewijziging: klik op "FM Assistent stoppen" en daarna weer op "FM Assistent".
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

## Hoe er gerekend wordt

- **Positiescore (1-20)**: gewogen gemiddelde van de attributen die in community-tests wedstrijden
  winnen (FM-Arena, patch 27.1.0): vooral Pace, Acceleration en Stamina, voor spitsen en centrale
  verdedigers ook Jumping Reach. CA telt niet mee.
- **Beste elf**: optimale verdeling over de formatie, alleen spelers met positiekennis 15+.
- **Doelsaldo**: scoreverschil x som van de positiegewichten. Een grove schatting, geschikt voor de
  rangorde, niet als voorspelling.
- **Geschiedenis per speler** (`/speler/<uid>`, klik op een naam): elke sync legt je eigen spelers vast
  (exact, tabel `fm_player_history`, bron `save`), elke scan een gescoute speler (bereik, bron `scout`).
  Eén momentopname per speler per in-game datum. Scores worden bij het tonen uitgerekend, dus een
  nieuwe weging geldt ook voor het verleden.
- **Vergelijk** (`/vergelijk`): een eigen speler (save) tegenover een gescoute speler van een club in je
  vergelijkingscompetitie (scoutingrapport, met bereik). Plus de beste gescoute alternatieven op die positie.
  Van de andere speler komen alleen club, posities, salaris, contract en waarde uit de save.
- **Grafieken** (`/grafieken`): positiescore en Pace + Acceleration per positie, en positiescore tegenover
  salaris met trendlijn (vanaf 5 spelers). Eigen selectie (exact) en gescoute spelers (bereik); de
  stippellijn per positie is de mediaan van de basisspelers in de competitie. Klik op een punt voor het verloop.
- **Scouting**: alleen wat je scouts zien (screenshots). Echte attributen uit de save worden alleen
  gebruikt voor je eigen selectie en voor clubtotalen in de competitievergelijking.
