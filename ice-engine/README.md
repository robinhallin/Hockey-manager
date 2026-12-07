# Ny ismotor: testversion 04

Fristående match- och seriemotor. **Den publicerade karriären har inte bytt motor.** Välj från spelets 28 lag i SHL och HockeyAllsvenskan. Testtrupperna kommer från spelets offentliga standardtrupper, inte en aktuell registreringslista eller en sparad karriär. Den sparade lagbilden är en testuttagning; den dynamiska bryggan i `season.js` kan ta emot andra tillgängliga spelare och coachens kedjor med samma spelar-ID.

## Vad motorn gör

- Kör puck och spelare i fasta 20 Hz. Spelarna anpassar fart, passningar och avslut till ork, puckbana, avstånd och roll. Matchdagens 2D-vy visar samma simulering som snabbspelet använder.
- Håller isen och matchklockan separata. Flygande byten sker spelare för spelare; icing låser spelarna på isen. Avvaktande offside kan spelas av när zonen rensas. Hybridicing använder en förenklad beräkning av vem som når pucken först.
- Hanterar mindre, avvaktande utvisningar, faktisk numerär, formationer för PP och BP, timeout och extra utespelare i tredje perioden.
- Avgör grundseriematcher med 3 mot 3, därefter straffar vid behov. Slutspelsläget upprepar 5 mot 5 tills det blir mål. Vid straffar räknas ett avgörande mål in i matchresultatet, inte som flera mål eller skott i isstatistiken. Regelreferens: [Svenska Ishockeyförbundets seriebestämmelser 2026/27](https://swehockey.se/media/bxbpbvqe/sb-2026-2027-260922.pdf).
- Exporterar matchprotokoll med slutresultat, poäng, matchhändelser, periodstatistik, spelarnas istid och poäng samt skott/räddningar. Samma färdiga match kan återläsas utan dubbelregistrering i provserien.

## Kör

```sh
node ice-engine/build-preview.cjs Hockey-Manager-Ismotor-test-04.html
node --test new-ice-engine.test.cjs new-ice-season.test.cjs
node ice-engine/calibrate.cjs
node ice-engine/season-check.cjs full
node ice-engine/season-check.cjs holdout
node ice-engine/season-check.cjs short
```

`full` och `holdout` använder olika uppsättningar hela matcher med de två ligornas spelare. `short` spelar ett helt 52-omgångsschema med förkortade perioder för att testa poäng, alla matcher och att spelares skott, mål och räddningar stämmer. Det är inte en kalibrering mot en hel SHL-säsong i realtid.

## Före karriärbyte

Verifiera den riktiga karriärens matchstart och rapportvägar med isolerade kopior av nya och äldre sparningar. Pågående gamla matcher ska avslutas i den motor de skapades med. Verifiera individuella spelarbyten i coachens speciallag från bänken och målvaktsbyten, prova rese- och utmattningseffekter över en längre säsong, och kontrollera regelundantag där ligor skiljer sig. Shootout har en förenklad skyttegradsmodell, även om matchresultat och ordning följer den valda tävlingsformen. Provtabellen är inte en full ersättning för alla tävlingsreglers särskiljning vid lika poäng. Börja med en opt-in testkarriär; inget automatiskt motorbyte av befintliga sparningar.


## Isolerat karriärprov

På utkastgrenen kan en **ny, ospelad grundseriematch i SHL/HA** köras i den nya motorn. Starta en lokal HTTP-server i repot, öppna t.ex. `http://127.0.0.1:8000/?icePilot=1`, skapa en testkarriär och välj **Använd nya motorn för den här matchen** på matchdagen. Läget har eget lagringsutrymme, finns inte på en publicerad webbadress och tar inte över en påbörjad klassisk match eller en medicinskt limiterad uppställning. Det separata motorformatet får inte importeras i en vanlig karriär.

Spara/pausa, ladda om webbläsaren och välj Fortsätt karriär. Samma puckläge, klocka, spelar-ID och slumpföljd laddas. Resultat, tabellpoäng och rapporten bokförs i en gemensam sparning genom spelets befintliga matchslut. Om skrivningen misslyckas kan samma slutresultat provas igen utan att räknas två gånger.

```sh
node --test new-ice-career.test.cjs new-ice-special-teams.test.cjs new-ice-round.test.cjs
# Med Python Playwright samt installerad Chromium (eller CHROMIUM_PATH):
python scripts/check-ice-career-browser.py
```

I pilotläget använder även övriga SHL- och HA-matcher i den aktuella omgången samma fasta 2D-motor. Varje möte låser trupp, taktik och egen slumpstart när testmatchen väljs. Två webbarbetare räknar övriga matcher medan matchdagen fortsätter; om arbetare inte kan öppnas används korta körpass i stället. Omladdning kan räkna om ännu osparade bakgrundsmatcher från de låsta matchuppgifterna utan att registrera någon match två gånger. Resultat, tabellpoäng och spelarrader för hela omgången sparas tillsammans. En kort bänk får dela spelare mellan kedjorna, men en spelare får inte förekomma två gånger på isen och skadade spelare uppfinns inte som ersättare. Utanför det lokala pilotläget används fortfarande den befintliga bakgrundssimuleringen. Karriärens PP1/PP2 och BP1/BP2 följer med in i den nya motorn. Ena enheten kan köas i förväg eller under utvisningen; den går på vid ett lagligt stopp eller spelare för spelare när ett byte är säkert. Om en nominerad spelare sitter i båset väljer motorn en ersättare utan att flytta på andra tillgängliga nomineringar. Istid i PP/BP kommer från spelarna som faktiskt var på isen. Vyn visar båda lagens PP- och BP-tid i den vanliga matchrapportens flik **Istid**. Ändringar av vilka individer som ingår i uttagningen görs före nedsläpp; piloten kan ändra vilken enhet som går på under matchen. Den här grinden täcker inte karriärens slutspel, aktiva medicinska minutgränser eller Electron.
