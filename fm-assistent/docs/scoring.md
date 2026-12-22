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
4. **Positiekennis.** Onder 20 gaat er iets af, bij keepers veel meer dan bij veldspelers. Onder 15 komt iemand
   niet in de elf. Op een wingplek (met bal M, zonder bal back) telt het gemiddelde van beide posities.
5. **Kleur.** Groen is de top 25% en rood de onderste 25% van de basisspelers op die positie in je competitie.

## Later en Totaal

- **Over 3 jaar (eigen spelers):** CA groeit per leeftijd zoals gemeten in de Leicester-save (53 spelers, juli 2028 tot
  september 2029), met PA als plafond. 1 CA is 0,065 scorepunt.
- **Over 3 jaar (gescoute spelers):** alleen de sterren van je scouts, nooit de echte PA. Zonder sterren: "?".
- **Totaal:** nu en later samen. Focus Nu telt later niet mee, Balans voor 35%, Toekomst voor 65%. Bij een
  huurling telt alleen nu.

## Wat onzeker is

- Schattingen van mij, niet gemeten: 1 ster is ongeveer 20 CA, en vanaf 31 jaar gaat er 0,3 punt per jaar af.
- CM is in geen van beide positietests apart getest. Het gewicht is het gemiddelde van DM en AM.
- De roltest komt niet van FM-Arena en is met één 3-4-2-1 gedaan. Bij spitsrollen is een groot deel ruis. De rollen
  Winger en Defensive Midfielder zijn niet getest.
- Alles is getest op 27.1. Volgens caiograco (studie 30) veranderde de update binnen 27.1 weinig. Voor 27.2 heb ik geen
  tests gevonden.
- Verschillen onder 0,3 punt zijn ruis. Daarom heet dat "zelfde niveau", en schuift de beste elf niet voor 0,15.
- Doelsaldo is een grove schatting voor de rangorde, geen voorspelling.

## Bronnen

- [Purity: attributes per position](https://fm-arena.com/threads/attribute-importance-by-position-in-fm27-a-test-on-my-own-tactic.125/)
- [caiograco: match engine](https://fm-arena.com/threads/fm27-match-engine-what-we-know-so-far.122/) en zijn
  [studies](https://github.com/caiograco289/Fm-Match-Lab/tree/main/docs/studies)
- [ZaZ: player attributes](https://fm-arena.com/threads/player-attributes.59/)
- [Tactiek TRSH 3133 CWDWB](https://fm-arena.com/threads/trsh-3133-cwdwb.887/): de rollen die de save niet prijsgeeft
- [Roltest van FM Delicious](https://fmdelicious.com/forum/topic/12538/fm27-player-attributes-by-role-781-200-matches-23-roles-tested)
