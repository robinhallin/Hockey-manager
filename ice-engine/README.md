# Hockey Manager: den svenska 2D-matchmotorn

## Så provar du den i en vanlig karriär

1. Öppna en **ospelad** matchdag i SHL eller HockeyAllsvenskan. Gå till **Inställningar → Matchmotor för din karriär** och välj **Ny svensk 2D-motor** före första nedsläppet. Du behöver inte starta en ny karriär. En redan påbörjad match behåller sin motor och sina regler.
2. Prova **Taktik → Uppspel och inträde** eller **Anfallszon/Försvarszon** för fem mot fem. Under **Snabbdirektiv och bänksnack** kan du ändra tempo, press och hur ofta laget söker avslut. Välj **Bänk** för kedjornas ork, timeout och målvaktsbeslut.
3. I **Matchvisning** kan du välja hel match, höjdpunkter eller text. Spelar du snabbare ändras inte simuleringsklockan. Matchen pausar vid vissa beslut, till exempel när en regel ger dig val av tekningssida.
4. Under **Händelser** kan du spela upp de senaste 10 eller 30 sekunder som har registrerats. Efter slutsignalen finns sparade målchanser och matchbild under **Matchrapport → Repriser**. Repriserna visar registrerade positioner, inte en omsimulering.
5. Vid problem med en sparning, ladda ned den ursprungliga sparningen **innan** du provar att importera en annan. Rensa inte webbläsardata för att försöka laga en karriär.

Välj **Klassisk matchmotor** om du föredrar den. Andra ligors befintliga tävlingsmotorer påverkas inte av det svenska motorvalet. Matchstatistiken är simulerad; beräknade xG är en modell av chansens kvalitet och ska inte läsas som spelarnas faktiska statistik.

## Utvecklingsprov och motortester

Den fristående testmotorn har 28 testtrupper från spelets offentliga standardtrupper. De är inte en aktuell registreringslista eller en sparad karriär. Karriärbryggan i `season.js` kan ta emot andra tillgängliga spelare och coachens kedjor med samma spelar-ID.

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

## Kontroller vid framtida motorbyten

Verifiera den riktiga karriärens matchstart och rapportvägar med isolerade kopior av nya och äldre sparningar. Pågående gamla matcher ska avslutas i den motor de skapades med. Verifiera individuella spelarbyten i coachens speciallag från bänken och målvaktsbyten, prova rese- och utmattningseffekter över en längre säsong, och kontrollera regelundantag där ligor skiljer sig. Shootout har en förenklad skyttegradsmodell, även om matchresultat och ordning följer den valda tävlingsformen. Provtabellen är inte en full ersättning för alla tävlingsreglers särskiljning vid lika poäng. Börja med en opt-in testkarriär; inget automatiskt motorbyte av befintliga sparningar.


## Historik: isolerat karriärprov

I det ursprungliga lokala utvecklingsprovet kunde en **ny, ospelad grundserie-, slutspels- eller träningsmatch i den svenska karriären** köras i den nya motorn. Starta en lokal HTTP-server i repot, öppna t.ex. `http://127.0.0.1:8000/?icePilot=1`, skapa en testkarriär och välj **Använd nya motorn för den här matchen** på matchdagen. Läget har eget lagringsutrymme, finns inte på en publicerad webbadress och tar inte över en påbörjad klassisk match. Det separata motorformatet får inte importeras i en vanlig karriär.

Spara/pausa, ladda om webbläsaren och välj Fortsätt karriär. Samma puckläge, klocka, spelar-ID och slumpföljd laddas. Resultat, tabellpoäng och rapporten bokförs i en gemensam sparning genom spelets befintliga matchslut. Om skrivningen misslyckas kan samma slutresultat provas igen utan att räknas två gånger.

```sh
node --test new-ice-career.test.cjs new-ice-special-teams.test.cjs new-ice-round.test.cjs
# Med Python Playwright samt installerad Chromium (eller CHROMIUM_PATH):
python scripts/check-ice-career-browser.py
python scripts/check-ice-career-competitions.py
```

I pilotläget använder även övriga SHL- och HA-matcher i den aktuella omgången samma fasta 2D-motor. Varje möte låser trupp, taktik och egen slumpstart när testmatchen väljs. Två webbarbetare räknar övriga matcher medan matchdagen fortsätter; om arbetare inte kan öppnas används korta körpass i stället. Omladdning kan räkna om ännu osparade bakgrundsmatcher från de låsta matchuppgifterna utan att registrera någon match två gånger. Resultat, tabellpoäng och spelarrader för hela omgången sparas tillsammans. En kort bänk får dela spelare mellan kedjorna, men en spelare får inte förekomma två gånger på isen och motorn hittar inte på ersättare för skadade spelare. Utanför det lokala pilotläget används fortfarande den befintliga bakgrundssimuleringen. Karriärens PP1/PP2 och BP1/BP2 följer med in i den nya motorn. Ena enheten kan köas i förväg eller under utvisningen; den går på vid ett lagligt stopp eller spelare för spelare när ett byte är säkert. Om en nominerad spelare sitter i båset väljer motorn en ersättare utan att flytta på andra tillgängliga nomineringar. Istid i PP/BP kommer från spelarna som faktiskt var på isen. Vyn visar båda lagens PP- och BP-tid i den vanliga matchrapportens flik **Istid**. Ändringar av vilka individer som ingår i uttagningen görs före nedsläpp; piloten kan ändra vilken enhet som går på under matchen. Svenska slutspelsmatcher och andra samtidiga SHL/HA-slutspelsmatcher följer upplägget med 20-minutersperioder i fem mot fem fram till första mål, utan straffläggning eller grundseriepoäng. Bäst av tre och bäst av sju använder karriärens vanliga seriebokföring. Se [SIF:s serie- och tävlingsbestämmelser 2026/27](https://swehockey.se/foerening/styrdokument/bestaemmelser/?epieditmode=False), § 5:8. Försäsongen behåller spelets träningsmatchsformat (förlängning och straffar vid lika), utan att ändra serietabell eller officiell spelarstatistik; matchrapport och belastning sparas. Även assistentens delegerade träningsmatch kan använda piloten. Schweiziska dubbelmöten med sammanlagda mål fortsätter i sin befintliga tävlingsadapter. Särskilda regelundantag, slumpmässiga matchskador och Electron är fortfarande inte färdigverifierade.


## Ligasiffror som kontroll

```sh
node ice-engine/check-realism.cjs fit
node ice-engine/check-realism.cjs holdout
```

Varje körning spelar 28 fulla matcher per liga med tydliga PP/BP-enheter. Urvalen har olika lagmöten och startfrön. Rapporten skiljer isens mål från ett eventuellt avgörande straffmål i tabellresultatet. De frysta jämförelsetalen kommer från SIF:s [SHL-skott och mål (5 december)](https://stats.swehockey.se/Teams/Statistics/ScoringAndGoalkeeping/20961), [SHL:s powerplay](https://stats.swehockey.se/Teams/Statistics/PowerplayAndPenaltyKilling/20961), [HA-skott och mål (6 december)](https://stats.swehockey.se/Teams/Statistics/ScoringAndGoalkeeping/20962) och [HA:s powerplay](https://stats.swehockey.se/Teams/Statistics/PowerplayAndPenaltyKilling/20962). Underlaget mäter rimlighet i grupp, inte vilket lag som ska vinna en enskild match.

### HockeyAllsvenskans övertid

[SIF:s regel 84.6, revision 2026/27:2](https://swehockey.se/media/oa2geeeh/justeringar-spelregler-foer-ishockey-2026-2027-revision-2.pdf) används bara i HockeyAllsvenskans grundserieövertid. Ett lag får inte spela pucken ur sin anfallszon och därefter spela den utanför zonen före en motståndare. Passningen ut ur zonen i sig ger ingen avblåsning. Vid förseelse får laget inte byta spelare och motståndaren väljer sida för en tekning i sin anfallszon. Upprepade förseelser av samma lag ger också lagstraff (2 minuter, inte personlig PIM). Om en motståndare tydligt kan spela pucken framåt kan domaren lämna fördel. Motorprovet uppskattar det läget med puckens rörelseriktning och en närliggande motståndare som rör sig åt rätt håll. I direktsändning pausar vyn för spelarens val; i snabbspel spelar motståndaren vidare om pucken går att ta. Äldre motorsparningar som saknar ligakod behåller sitt tidigare regelval.

```sh
node --test new-ice-ha-overtime.test.cjs
```

Kalibreringsprovet ökade benägenheten att ta ett redan öppet skott i HA, och lät en skymd målvakt reagera något sämre i numerärt överläge. En starkare variant förkastades (30–36 % PP i SHL mot 22 %). Nedan är mätta värden med den försiktigare varianten. Mål inkluderar ett eventuellt avgörande straffmål per match i tabellen.

| Liga | Skott/lag och match (fit/holdout) | Mål/lag och match | PP-procent |
|---|---:|---:|---:|
| SHL | 25,07 / 27,14 | 2,61 / 2,80 | 22,42 / 24,32 |
| HA | 24,46 / 27,41 | 2,73 / 2,57 | 22,98 / 20,74 |

HA har kvar lägre målproduktion än referensens 2,93, och matchurvalen visar fortfarande tydlig variation i antal skott. Det är inte ett skäl att anpassa nästa förändring efter just dessa frön; en hel säsong är nästa kalibreringskontroll.

### Bänkcoachning i karriärprovet

Vid en tillåten avblåsning kan ditt lag ta sin enda timeout. Match- och utvisningsklockan står stilla och båda lagen återhämtar sig. Rapporten sparar den faktiska återhämtningen. I tredje perioden kan du välja **Ta ut målvakten**, **Behåll eller sätt tillbaka målvakten** eller lämna beslutet till automatiken. Matchvyn skiljer en begärd ändring från läget på isen och visar antalet utespelare. Laget måste ha pucken på anfallssidan och en extra utespelare tillgänglig innan målvakten åker av. En manuell retur under pågående spel väntar tills pucken är ute ur egen zon och inget skott pågår. Vid avblåsning återgår uppställningen till spel med målvakt. Valet och timeouten följer med i motorsparningen.

```sh
python scripts/check-ice-career-bench.py
```

### Begränsad comeback i karriärprovet

En uttagen spelare med begränsad comeback spelar högst sin individuella istid. Räkningen avser tid på isen, inte matchklockan. En målvakt med minutgräns behöver en spelklar reserv utan begränsning. Saknar en trupp spelklara ersättare säger piloten till i stället för att låta en begränsad spelare överskrida gränsen. Vid gränsen stannar en direktsänd match och visar vem som lämnar; samma lag och tider fortsätter efter omladdning. Spelaren kan inte återkomma i ordinarie kedjor, speciallag, vid icing eller i straffläggningen. Rapporten använder verklig istid och belastning läggs till en gång tillsammans med slutresultatet. Detta är spelets comebackregel, inte ett försök att bedöma skador i verkligheten.

```sh
node --test new-ice-medical.test.cjs
python scripts/check-ice-career-medical.py
```

### Säsongsprov och slutspelsdagar

I en aktiverad svensk testkarriär räknas övriga slutspelsmatcher med samma motor även när ditt lag har frirond eller har åkt ur. En omladdning före resultatet återupptar den sparade omgången; tabell, serie och spelarstatistik registreras exakt en gång. Finns ingen sparad omgång skapas den när tränaren väljer att fortsätta slutspelsdagen. Schweiziska dubbelmöten behåller sin egen uppsättning regler.

Tabellen i testkarriären bryter lika poäng med målskillnad, gjorda mål och därefter de berörda lagens inbördes matcher ([SIF:s bestämmelser § 5:7 D](https://www.swehockey.se/media/r1ickxrh/taevlingsbestaemmelser-2026-2027.pdf#page=31)). Vid ett helt oavgjort utfall använder piloten en sparstabil lottning. Den bokar ännu inte en särskild skiljematch.

HA-regeln om zonutspel gäller inte vid numerärt över- eller underläge. Ett missat skott som rundar sargen ut ur zonen är inte en förseelse. Se [den integrerade regelboken, § 84.6](https://pdf.mediahandler.se/pdf/Spelregler_for_ishockey_2026-2027/138/).

```sh
node scripts/check-ice-career-season.cjs HV71
node scripts/check-ice-career-season.cjs AIK
node ice-engine/check-realism.cjs audit
```

Säsongsprovet räknar 52 omgångar och efterföljande slutspel med förkortad istid för att belasta karriärens tabeller, spelschema, rapporter och ligabyten. Det är inte ett mått på realistisk målproduktion. För den används i stället audit-urvalets 112 hela matcher, med separata lagmöten/startfrön från fit och holdout.

Audit (56 matcher per liga) gav i den här versionen SHL 26,79 skott, 2,79 tabellmål och 20,00 % powerplay per lag, mot 26,32, 2,69 och 22,12 % i referensen. HA gav 25,78 skott, 2,98 tabellmål och 22,94 % powerplay mot 27,45, 2,93 och 23,01 %. Det oberoende urvalet bekräftar målnivån bättre än det mindre holdout-urvalet. HA når den med något färre skott och något fler PP-tillfällen; båda är kvarvarande skillnader mot referensen.

### Matchvy, testprofil och senare aktivering

Testmatchens matchtavla visar hemma/borta, period, skott, farliga lägen och utvisningstid tillsammans med rinken. Bredvid finns **Taktik**, **Bänk** och **Matchlogg**. Piltangenter, Home och End växlar den markerade fliken; paus och fortsatt spel behåller fokus på knappen. Vid liten bredd ligger rinken ovanför bänken. Flikvalet följer motorsparningen.

Electron kan testa den nya motorn offline i en separat mapp under en uttryckligen vald utvecklar/testprofil. Installerade versioner kan inte aktivera den mappen med testmiljövariablerna. Provet startar en klassisk karriär, kör sedan en ny match separat och verifierar att den klassiska filen inte har ändrats.

Den svenska motorn är valbar i ordinarie spel. Tränaren väljer motor per karriär via Inställningar på matchbänken före nedsläpp. Valet tar ingen yta från rinken i det klassiska läget. En redan påbörjad klassisk match behåller sin motor. Nya svenska matcher låser den valda planen vid start. Schweiziska möten med sammanlagda mål fortsätter i den klassiska adaptern. En vanlig och en isolerad testsparning kan inte tas för varandra. En version som inte stödjer en redan sparad spatial karriär behåller originalfilen utan att försöka skriva om den.

```sh
python scripts/check-ice-matchday-layout.py
python scripts/check-ice-release-route.py
# Windows med installerade skrivbordsberoenden:
node desktop/ice-pilot-ui.cjs
```

### Matchskador i den nya motorn

Skaderisk beräknas för uttagna spelare efter faktisk istid och lagets speldata. Modellen använder egen slumpföljd, skild från puck och avslut. Spelaren tas ur matchen bara om en tillgänglig ersättare kan gå in. För målvakter används en registrerad, spelklar reserv. Vid en egen skada stannar direktsändningen: tränaren kan välja nästa kedja eller fortsätta med den spelklara ersättaren. Beslutsläget, spelaren och den nya uppställningen överlever omladdning. Snabbsimulering använder samma matchhändelser.

Efter slutsignal sparas skadan, istiden och omgångens resultat tillsammans i det ordinarie spelprotokollet. Det gäller även skador i andra lag i simulerade svenska matcher. Ett misslyckat sparförsök återställer hela omgången, inklusive nya skador. Den här modellen är till för spelbalans och ska inte användas för medicinska bedömningar utanför spelet.

```sh
node --test new-ice-injury.test.cjs
python scripts/check-ice-career-injury.py
```

### Omkalibrering efter nya skridsko-, roll- och taktiksystem

En separat revision för nya svenska 2D-matcher justerar två saker: SHL-spelare väljer redan möjliga avslut något mer återhållsamt; nära mål når målvakten puckar marginellt längre ut i spel som inte är powerplay. Det sker i de vanliga spelmomenten, inte genom bonusar för ett visst lag, ett underläge eller ett förutbestämt resultat. Redan startade och frysta matchuppställningar från äldre versioner behåller tidigare regler.

Oberoende kontroll: samma 128 unika ligafall jämförs före/efter i vardera ligan. De 256 basfallen och 256 nya körningarna gav följande genomsnitt. Mål inkluderar förlängning men inte straffläggning.

| Liga | Skott på mål per lag: före → efter | Mål per lag: före → efter | Powerplay: före → efter |
|---|---:|---:|---:|
| SHL | 27,00 → 26,89 | 3,08 → 2,87 | 23,80 → 24,14 % |
| Hockeyallsvenskan | 27,41 → 28,66 | 3,28 → 2,93 | 23,21 → 23,06 % |

De frysta siffrorna för december 2026 ovan gav 2,69 respektive 2,93 mål under spel per lag och match. Som kontroll gav hela grundserien 2025/26 **2,75** respektive **2,71** mål per lag och match, **24,48** respektive **26,47** skott på mål, och **25,28 %** respektive **22,68 %** i powerplay. Se [SHL skott](https://stats.swehockey.se/Teams/Statistics/ScoringAndGoalkeeping/18263), [SHL powerplay](https://stats.swehockey.se/Teams/Statistics/PowerplayAndPenaltyKilling/18263), [HA skott](https://stats.swehockey.se/Teams/Statistics/ScoringAndGoalkeeping/18266) och [HA powerplay](https://stats.swehockey.se/Teams/Statistics/PowerplayAndPenaltyKilling/18266).

Hockeyallsvenskans målsnitt ligger närmare det aktuella referensprovet utan att ändra PP-procenten påtagligt, men skottvolymen är för hög i nya provet. SHL har fortfarande fler mål och skott än jämförelsematerialet. Avblåsningar, icing och offsides redovisas som spelmätningar; jämförbara offentliga totalsiffror har inte bekräftats. Inga påståenden om riktig hemmafördel eller exakta spelarutfall. Förlopp, lagstyrka och kalender kan skilja sig mellan urvalen.

Exakta prov inklusive frön och råsummor finns i [kalibreringsrapporten](calibration-2025-26.json). Kommandot `node ice-engine/audit-realism.cjs SHL 128 5000 2 1` upprepar provet; ersätt SHL med HA eller avsluta kommandot med 0 för tidigare version.

### Kontroll av komplett 2D-match

`node ice-engine/check-invariants.cjs 12` spelar två svenska ligaurval och granskar att puck och spelare hålls på isen, att puckägaren finns på isen, att spelklockan stannar vid tekningar, att mål/skott stämmer överens i tre datakällor och att en återupptagen motor följer exakt samma startfrö som en obruten match. I åtta extra matcher använder vi snabbdirektiv och pausprat, och jämför en match med upprepade återläsningar och inspelade repriser mot en obruten match.

Arbetsflödet **Ice Engine Extended Audit** räknar 1 024 fulla matcher per liga med skilda frön, rapporterar seriemått och kontrollerar ovanstående invarianta egenskaper separat. Värden som inte har jämförbara officiella referenser redovisas som spelmätningar, inte som verifierad realism. Det återskapar inte verkliga klubbars matchresultat.

Kvalitetsprovet skiljer också skottval från skottkvalitet: snabbdirektivet Skjut oftare påverkar vad spelaren väljer, inte kvaliteten på ett identiskt läge.

Det visuella matchprovet granskar båda motorerna vid 1366×768, 1440×900, 1920×1080, 2560×1440, 3440×1440 och 3840×2160 samt 390×844. Sätt `MATCH_ARENA_SCREENSHOTS` till en befintlig mapp om du vill få en bild per motor och storlek.

#### Resultat från den fristående slutkontrollen

[2 048 fullängdsmatcher på kvalitetsgrenen](https://github.com/robinhallin/Hockey-manager/actions/runs/48676342313), 1 024 i respektive liga. Det är andra frön än i kalibreringsurvalet. [Råsiffror och testjobb](quality-audit-2048.json) finns i repot.

| Spelvärde | SHL | HockeyAllsvenskan |
|---|---:|---:|
| Mål per lag/match, utan straffläggning | 2,74 | 2,96 |
| Skott på mål per lag/match | 27,41 | 27,72 |
| Powerplay | 23,54 % | 23,39 % |
| Förlängning eller straffläggning | 18,75 % | 16,89 % |

Jämfört med de frysta decemberreferenserna ligger båda målsnitten nära, men SHL:s simulerade skottvolym är fortfarande något hög. Provets cirka 24–25 offsides per match är en **spelobservation**, inte ett verifierat verklighetssnitt. Det går också att få andra värden med andra trupper, taktikval och startfrön.
