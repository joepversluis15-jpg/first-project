# Hoe de scores werken

Eén score van 1 tot 20 per rol in je tactiek. Alles op 1 geeft 1, alles op 20 geeft 20. CA telt niet mee
in de score van nu: bij gelijke attributen doet CA in de tests niets.

## Stap voor stap

1. **Gewicht per positie.** Hoeveel doelsaldo per seizoen levert +1 op een attribuut op bij één speler op die
   positie? Gemiddelde van twee onafhankelijke tests op FM-Arena: Purity (200.000 wedstrijden) en
   caiograco (studie 13b).
2. **Drempels.** Een punt is niet overal evenveel waard. Pace en Acceleration tellen het zwaarst tot 13 en 11, daarna
   minder. Jumping Reach telt juist vooral boven 9, Stamina vooral onderaan, en Work Rate boven 9 niet meer
   (`CURVES` in `lib/scoring.ts`, uit caiograco studie 12).
3. **Rol.** Per rol (OCB, BPD, CF ...) schuift het gewicht richting de uitslag van de roltest. Half bij rollen die
   opnieuw getest zijn, een kwart bij de rest, en nooit meer dan 30%. Niet geteste rollen krijgen het gewicht van
   de positie.
4. **Positiekennis.** Een verdediger of middenvelder verliest pas onder 16 iets, een aanvaller onder 18. Op kennis 10
   kost dat per seizoen ongeveer 1,7 doelsaldo achterin en op het middenveld, 2,5 bij AMC en vleugel, 2,9 bij een
   spits en 16 bij een keeper. Voor veldspelers wordt het onder 10 niet erger. Onder 12 komt iemand niet in de elf. Op
   een wingplek (met bal M, zonder bal back) telt de aftrek van beide posities voor de helft.
5. **Kleur.** Groen is de top 25% en rood de onderste 25% van de basisspelers op die positie in je competitie.

## Wie staat bij welke rol (Scouting)

De posities komen uit de tekst in je screenshot. Op een wingplek (met bal M, zonder bal WB) moet een speler WB of M aan die
kant hebben: alleen D (R) is niet genoeg. Bij DM/CB is DM genoeg; mist hij DC, dan staat dat erbij. Haal je iemand
zelf van een plek af, dan staat dat in `fm_scouted.extra.hidden` en blijft het zo bij een nieuw screenshot.

## Eerst vervangen (Scouting)

Per plek in je elf: hoeveel doelsaldo per seizoen je mist tegenover de beste 25% van je competitie (`lib/replace.ts`).
Nu telt je basisspeler, over 3 jaar je beste elf van dan: huurlingen zijn dan weg en eigen talent telt mee. "Nu en
later" weegt beide volgens je focus. Kandidaten vergelijken we op dezelfde manier: nu met je zwakste basisspeler op die
rol, over 3 jaar met de zwakste van dan. Prijs en budget tellen niet mee.

## Alle rollen (Scouting)

Per plek in je tactiek een score met bal en een zonder bal, elk met de gewichten van de positie in die fase. FM leest
positiekennis ook per fase (caiograco, FM-Arena thread 140). Hier gaat niets af voor positiekennis, want die controleert
Joep zelf in FM. De roltest ging over rollen met bal, dus zonder bal telt alleen de positie.

## Beste bank (Team en Wedstrijd)

Negen wissels bij een gekozen elftal (`lib/bench.ts`). Voor elke plek zit de beste vervanger erbij, ook als daarvoor één
basisspeler moet opschuiven. De plekken die overblijven gaan naar wie minuten nodig heeft (belofte, of te weinig gespeeld
voor zijn contractstatus) en naar eigen talent dat nog groeit, min wat het aan kwaliteit kost.

Eigen aannames, geen metingen: een basisspeler is na een uur 25 punten conditie kwijt, in één op de vier wedstrijden valt er
iemand vroeg uit, en een ster hoort 75% te spelen, een belangrijke speler 65%, een basisspeler 50% en een selectiespeler 25%.
Bij een huurling telt de status niet, want die is van zijn eigen club.

## Later en Totaal

- **Over 3 jaar (eigen spelers):** CA groeit per leeftijd zoals gemeten in de Leicester-save (53 spelers, juli 2028 tot
  september 2029), met zijn groeiplafond als grens. 1 CA is 0,065 scorepunt.
- **Groeiplafond (alleen eigen spelers):** elke speler heeft een verborgen niveau van 1 tot 5. Zijn CA stopt op 70, 75,
  85, 95 of 100% van zijn PA. Gecontroleerd in de Leicester-save: tussen 19 oktober en 4 november 2029 groeide 1% van
  de 4.420 spelers t/m 21 jaar op hun plafond, tegen 23% van de rest. FM bepaalt het opnieuw bij een nieuw contract, een
  transfer, een verhuur, een nieuwe manager of andere trainingsfaciliteiten. Professionalism, Ambition, Determination,
  faciliteiten en moraal maken een hoog niveau waarschijnlijker. Op de transferlijst kan het alleen dalen (uit FM24).
- **Groei in de tabel (`growthOf`, alleen eigen spelers):** "+8" is de verwachte CA erbij in drie jaar. "zit vast" is op zijn
  plafond met minstens 5 CA over tot zijn PA; oranje als een nieuw contract kan helpen, grijs bij een huurling. "op max" en
  "bijna max" hebben vrijwel niets meer te winnen, "stopt" is vanaf ongeveer 29 jaar.
- **Achteruitgang:** begint tussen 27 en 33 jaar, afhankelijk van karakter, Injury Proneness, Strength en positie. Het
  eerste jaar kost 0,25 punt, elk volgend jaar 0,5.
- **Over 3 jaar (gescoute spelers):** met de echte CA en PA uit je save, zonder groeiplafond. De app rekent er alleen mee en
  toont ze nergens (keuze van Joep, 28 december 2026). Staat hij niet in je save, dan tellen de sterren. Zonder beide: "?".
- **Sterren uit een screenshot:** geteld uit de pixels (`lib/stars.ts`), niet door het AI-model. Witte sterren tellen half.
- **Attributen uit een lijst:** ook uit de pixels gelezen (`lib/table.ts`), op de vorm van elk cijfer (`lib/glyphs.ts`). Het AI-model
  leest alleen namen, clubs, posities, bedragen en kolomkoppen. Een cijfer dat niet zeker is blijft leeg. Een spelersprofiel
  leest het model wel in zijn geheel.
- **Totaal:** nu en later samen. Focus Nu telt later niet mee, Balans voor 35%, Toekomst voor 65%. Bij een
  huurling telt alleen nu.

## Wat onzeker is

- Schattingen van mij, niet gemeten: 1 ster is ongeveer 20 CA, en 0,25 en 0,5 punt achteruitgang per jaar.
- De leeftijd waarop een speler achteruitgaat komt uit de code van FM24. Voor FM27 is dat niet nagemeten.
- Positiekennis: caiograco meet boven 15 geen verlies, HarvestGreen voorin wel al op 16. De app zit ertussenin.
- CM is in geen van beide positietests apart getest. Het gewicht is het gemiddelde van DM en AM.
- De roltest komt niet van FM-Arena en is met één 3-4-2-1 gedaan. Bij spitsrollen is een groot deel ruis. De rollen
  Winger en Defensive Midfielder zijn niet getest.
- Alles is getest op 27.1. Volgens caiograco (studie 30) veranderde de update binnen 27.1 weinig. Voor 27.2 heb ik geen
  tests gevonden.
- Verschillen onder 0,3 punt zijn ruis. Daarom heet dat "zelfde niveau", en schuift de beste elf niet voor 0,15.
- Doelsaldo is een grove schatting voor de rangorde, geen voorspelling.

## Signalen en tips die niet in de score zitten

- **Trainingsfocus** (t/m 24 jaar): Quickness, tenzij zijn positie en attributen iets anders vragen (`lib/training.ts`).
- **Omscholen** wordt alleen voorgesteld t/m 24 jaar. Tot 19 gaat het vlot, daarna steeds trager.
- **Wedstrijdritme**: onder 80% sharpness krijgt een basisspeler een melding.
- **Standaardsituaties** (Team → Standaardsituaties): per situatie de beste van drie sets volgens Purity ([FM-Arena 576](https://fm-arena.com/threads/purity-set-pieces-v1.576/)). Het getal is het doelsaldo per seizoen uit die situatie, niet de winst tegenover de standaardinstelling. Welke attributen per taak tellen komt van [FMPortugal](https://fmportugal.net/en/bolas-paradas-fm27/); de gewichten in `lib/set-pieces.ts` zijn een eigen schatting. De .fmf-bestanden zijn versleuteld: de app ziet alleen of ze in de map staan.
- **Tactiekcheck** (Team → Tactiekcheck): je officiële wedstrijden van dit seizoen naast de FM-Arena-test van dezelfde tactiek (cijfers per 38 wedstrijden, in `lib/tactic-check.ts`). Met welke tactiek je speelde blijkt uit de posities van de basisspelers in de save; twee versies met dezelfde posities zijn niet uit elkaar te houden. Aanvallende plekken worden beoordeeld op goals plus assists en vallen pas op bij meer dan 1,5 keer de toevallige spreiding (wortel van het verwachte aantal); keeper, CB en DM op 0,2 verschil in cijfer. Onder vijf wedstrijden geen oordeel. FM-Arena test met andere spelers en tegenstanders dan jij, dus vergelijk vooral de verhoudingen.
- **Wedstrijddag** (Team → Wedstrijd): conditie en sharpness halen punten van Pace en Acceleration af, daarna telt de gewone score. Conditie 90% kost 0,8 punt en 70% 2,7; sharpness 80% kost 1,3 en 60% 2,8, met rechte lijnen ertussen ([FM-Arena 140](https://fm-arena.com/threads/inside-the-fm27-match-engine-how-it-actually-works.140/)). Het is één meting met één selectie, dus ruw. Bij keepers telt alleen Acceleration, en licht, dus daar verandert de score nauwelijks. Blessures en schorsingen komen uit de save; een schorsing telt alleen als hij voor de competitie van de volgende wedstrijd geldt.
- **Waarde**: daalt na zijn 30e en als het contract korter dan ongeveer 450 dagen loopt.
- **Gemiddeld cijfer** wordt vergeleken met je andere spelers op dezelfde positie. FM beloont posities verschillend.

## Gelezen en bewust niet gebruikt

- Tactieken, familiarity en trainingsschema's: gaan niet over welke speler waar past.
- Traits, Consistency en Important Matches: geen of een te klein effect in de tests.
- De mod met andere match ratings: verandert het spel zelf.
- Het AI-playbook en gewichten die met een AI gemengd zijn: vatten bronnen samen die hier al in zitten.
- De attributentest van HarvestGreen: bevestigt de volgorde van de huidige gewichten, dus geen wijziging.

## Bronnen

- [Purity: attributes per position](https://fm-arena.com/threads/attribute-importance-by-position-in-fm27-a-test-on-my-own-tactic.125/)
- [caiograco: match engine](https://fm-arena.com/threads/fm27-match-engine-what-we-know-so-far.122/) en zijn
  [studies](https://github.com/caiograco289/Fm-Match-Lab/tree/main/docs/studies)
- [ZaZ: player attributes](https://fm-arena.com/threads/player-attributes.59/)
- [Tactiek TRSH 3133 CWDWB](https://fm-arena.com/threads/trsh-3133-cwdwb.887/): de rollen die de save niet prijsgeeft
- [Roltest van FM Delicious](https://fmdelicious.com/forum/topic/12538/fm27-player-attributes-by-role-781-200-matches-23-roles-tested)
- Groeiplafond: FM-Arena, thread 115
- Positiekennis en rollen (HarvestGreen): FM-Arena, thread 885
- HarvestGreen: attributen en omscholen: FM-Arena, thread 276
- Groei en trainingsfocus: FM-Arena, thread 549
- Achteruitgang met de leeftijd (FM24): FM-Arena, thread 941
- Waarde, transfers en reputatie: FM-Arena, thread 742
- Match ratings: FM-Arena, thread 1019
