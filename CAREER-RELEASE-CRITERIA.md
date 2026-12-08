# Hockey Manager: vad svensk 1.0 ska klara

Målet är en sammanhängande SHL-/HA-karriär för dator, inte flest möjliga flikar. Nya ligor, installerare och experimentella visningslägen är inte krav för den här milstolpen. Befintliga karriärer och andra spelbara ligor ska inte försämras.

| Flöde | Godkännandekrav | Kontroll |
| --- | --- | --- |
| Sparning | Fortsätt från samma dag och samma match; exportera och importera både normal och komprimerad originalfil. Ett avslag får inte ersätta aktiv karriär. | `career-save-integrity.test.cjs`, `career-recovery-import.test.cjs`, `scripts/check-ice-release-route.py` |
| Från första dag till premiär | Premiären visar alla utestående krav, faktiska positionsantal, ansvar och vägar till åtgärd. Klubben kan starta när kraven är uppfyllda. | `season-readiness.test.cjs`, `scripts/check-season-readiness.py` |
| Klubbbygge och spelarutveckling | En observation kan leda till ett bud, avtal och riktig istid. Skada påverkar uttagning; rehabilitering och träningsval följs upp. Inga dubbla registreringar eller felaktiga budgetposter. | `scripts/check-career-workflows.cjs`, komplettera med en mänsklig genomspelning av två försäsonger |
| Matchdag | Paus, taktiska val, kedjebyten, matchrapport och omladdning fungerar utan att ändra det simulerade utfallet. Samma layoutregler på vanliga datorupplösningar. Mät balans över många matcher, inte från ett enda resultat. | `scripts/check-match-arena.py`, motorernas regressions- och balanstester |
| Slutspel och ny säsong | Både SHL- och HA-karriärer når ny premiär; tabell, lön, avtal, historik och seriebyten överlever säsongsskifte och omladdning. Kör också flera riktiga säsonger utan konstgjorda kontraktsförlängningar. | `scripts/check-ice-career-season.cjs` för matchregler, `scripts/career-long-run.cjs` för kalender, ekonomi och kontrakt |
| Arbetsytor | Från inbox och startvy når spelaren rätt beslut och kan backa till samma lista. Prova helheten med mus och tangentbord, inklusive frånvaro av data och sparfel. | Riktade webbläsartester och genomspelning på stor skärm |

## Första genomgången

- En komprimerad originalsparning avvisades i importen trots att spelet självt hade skapat den. Originalfiler går nu genom samma avkodare som den lokala sparningen och därefter genom samma kontroller som vanlig import.
- Premiärvyn visade ett hinder i taget efter ett startförsök. Nu visas alla krav på samma plats, med länkar till rätt åtgärd och en startknapp som aktiveras när alla krav är klara.
- Säsongsavslutet visade seriebyten som rådata. Det visar nu klubbnamn och vad som händer med respektive klubb.

## Nästa verifiering före färdigförklaring

1. Kör flera svenska säsonger med normala avtal och ekonomi. Kontrollera särskilt om en spelare med liten budget har en begriplig väg ur en tunn trupp.
2. Jämför samma trupp före och efter taktik-/träningsbyte, och kontrollera att motorns utfall och spelarnas beslutsunderlag går att läsa i matchrapporten.
3. Prova ett helt sammanhängande flöde med de riktiga kontrollerna: kalender → scouting → bud och förhandling → uttagning → match → rapport → omladdning → ny säsong. Separera resultat från huvudlösa tester och faktiskt användargränssnitt.

En grön testsamling är inte i sig en färdigförklaring.

## Taktik före nedsläpp

Valen på matchbänken visar den motor som faktiskt ska användas. I svenska 2D-läget väljs spelsätt och byteslängd; separata reglage från den klassiska motorn påstås inte styra 2D-spelet. Ett redan påbörjat klassiskt möte behåller sina gamla reglage.
