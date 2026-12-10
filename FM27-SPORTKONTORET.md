# Sportkontoret: FM27-inspirerat rekryteringsflöde

## Etapp 1: från truppbeslut till scoutunderlag

- Truppplanering visar avtalsgrundade alternativ för innevarande och de två följande säsongerna. Ett avtal på ett år efter nästa säsongsskifte räcker till den säsongen, inte två. Avtalsplanen är inte en automatiskt uttagen matchtrupp.
- Rollen Spelfördelande center accepterar centrar, inte kantspelare. Sök förstacenter öppnar ett separat fokus för rätt säsong. Äldre rekryteringsfokus påverkas inte.
- Ett fokus kan kartlägga en vald marknad. Finland, Hockeyallsvenskan och övriga val som visas använder marknader spelet faktiskt kan söka. Ett uppdrag granskas innan det kostar pengar, och bekräftat uppdrag kopplar upp till tre nya spelare till samma fokus. Fortfarande fyra kandidater totalt i en jämförelse.
- I jämförelsen skiljs aktuell taktik, observerad roll, registrerade grundseriematcher, poäng per 60 vid minst en timmes fullständigt registrerad istid och löneunderlag åt. Oobserverad taktisk matchning visas inte. Jämförelsen uppskattar inte saknade matcher eller istid.
- Spelarsök, agentkontakt, bud, konkurrerande klubbar, lånehantering och genomförda affärer använder befintliga funktioner. Denna etapp inför inte ett andra ekonomisystem eller nya transferregler.
- Kompatibilitet: tillägg till befintliga fokus/jobbrader. Inga byten av spelar-ID, sparformat, truppmedlemskap eller kontrakt när man öppnar vyer.

## Fortsättning

1. Scoutkampanjer: tydliga krav kontra önskemål, prioritet, fortsatt bevakning och respons på nya kandidater. Datera underlagen och skilj saknad information från svag matchning.
2. Beslutsunderlag: mer av den verkliga statistiken, jämför i rätt tävling och markera liten stickprovsstorlek. Kontrakt, låneutrymme och juniorpåverkan ska kunna vägas i samma beslut.
3. Levande marknad: klubbförfrågningar, riktade spelerbjudanden, agenter och konkurrens med begripliga villkor. Bud, motbud, totalkostnad, reservationsbelopp och tidsfrister ska dela den befintliga affärsmotorn.
4. Personal, marknader och mandat: scoutens kunskap ska påverka kostnad, ledtid och rapport. Delegering ska ha tydliga budgettak och aldrig överraska med ett godkänt avtal.
5. Uppföljning: beslut från truppbehov till matchanvändning och utveckling. Testa HV71:s novemberkväll och en mindre klubb. Exempelbelopp är spelbalans, inte verkliga spelares avtal.

## Verifiering

Kör `node --test recruitment-planning.test.cjs` och Chromium-skriptet `scripts/check-recruitment-planning.py` (använder `CHROMIUM_PATH` om angett). Det senare klickar från ett avtalshål i HV71 till finsk scoutbeställning, sparar, laddar om, öppnar den faktiska inkorgsleveransen och jämför spelarna. Kontrollerar också mobilbredden.

## Etapp 2: löpande scoutkampanjer
- Ett marknadsuppdrag sparar åldersspann, lönetak, valt attributkrav och prioritet i sitt underlag. Alla kandidater som saknar ett tillräckligt underlag visas som osäkra; ett osäkerhetsintervall som korsar ett krav är en nära träff.
- Hög prioritet har en tydlig separat offert: upp till två dagar kortare väntetid per observation där det går och 25 procent högre avgift. Den kringgår inte scoutens kapacitet eller tid mellan verkliga observationer.
- Löpande bevakning aktiveras först när den första offerten godkänns och har ett separat, avgränsat tak för uppföljningen. Kontroll var fjortonde speldag, högst en ny kandidat per kontroll, och en pågående rapport avslutas innan en ny beställs. Den väntar vid full lista, otillräckligt underlag, budget eller scoutkapacitet. Paus är möjlig direkt i fokuset.
- Värvningar och agentkontakter startas inte av bevakningen. Uppdragsavgifter är spelbelopp.

## Etapp 3: från jämförelse till beslut
- Samma kandidater jämförs separat med och utan puck utifrån observerade intervall och klubbens valda spelstil. Okända spelare får inte en dold rangordning i jämförelsen.
- Kontaktbesked från den befintliga agentvägen kan jämföras som ett tvåårigt räkneexempel, inklusive öppet löneutrymme och totalkostnad. Det är ingen förhandling eller registrering förrän spelaren får ett faktiskt bud i nästa vy.
- Aktuella junioralternativ i samma positionsprofil visas intill jämförelsen. Knappar går till exakt kandidat eller juniorvy. Inga spelarroller, bud eller junioravtal ändras av navigeringen.

## Etapp 4: klubbförfrågningar, lån och konkurrens
- En konkret roll kan efterlysas hos klubbar på en vald marknad. Efter tre speldagar visas högst ett förslag per klubb, baserat på marknadsstatus och om den befintliga klubbmotorn faktiskt tillåter ett lån eller en försäljning. Klubbar kan ge noll svar. Svaren håller inte spelaren åt dig och skapar inga bud.
- Lånebehov visar klubbar med verklig otillräcklig tillgänglighet i truppen. En egen utlåningsbar spelare kan öppnas direkt med rätt mottagare i spelets befintliga låneformulär. Löner, löneandel, spelbeslut och registrering tillhör den befintliga motorn.
- När spelaren och klubben svarar på en agentkontakt kontrolleras verkliga giltiga konkurrerande AI-bud. Rapporten anger klubben och datumet för beskedet, inte privata AI-scoutlistor eller konkurrentens lön. Uppgiften är inte en garanti för att budet ligger kvar.

## Etapp 5: scoutstabens mandat
- Kontorets tabell visar vilka scouter som är lediga, vilka som är bättre på aktuell nivå kontra utveckling och deras faktiska kännedom om marknaderna som finns i urvalet. Vid förslag prioriteras ledig personal med kompetens och områdeskännedom för uppdraget.
- Ett valfritt mandat bestämmer marknader, samlat månadstak och namngiven scout för löpande och delegerade uppdrag. Det skapar inte en scoutorder och ändrar inte budget när det sparas. Manuella uppdrag förhandsgranskas separat. Spelaravtal och agentkontakter delegeras inte automatiskt.
- De regionala uppdragskostnaderna bygger på spelets befintliga resor, uppdragstyp och kapacitet. Aktuell version modellerar inte månadsabonnemang för hela världen eller en separat ny anställningskategori för analytiker; ligastatistiken används som eget beslutsunderlag och saknade mätvärden visas inte som fakta.
- Regler och exempelbelopp är spelets modell. Grundseriedata på spelarnivå visas där ligan faktiskt har registrerat den.

## Etapp 6: Nordamerika och registrerat analysunderlag
- AHL blir ett marknadsval för namngivna kontrakterade spelare som faktiskt följs i karriären. De syntetiska platserna i lagmodellen är inga värvningsbara individer.
- Scouten kan använda registrerade AHL-framträdanden från de senaste 35 dagarna. Faktiska spelsiffror i karriären hålls isär mellan klubb, liga och grundserie/slutspel. Utan tillräcklig registrerad istid finns ingen P/60-siffra. Mer avancerade siffror utan mätunderlag visas inte.
- AHL-spelare går från scoutkortet till NHL-klubbens befintliga låneformulär. Formuläret öppnas utan att skicka lån; klubbens och spelarens ordinarie beslut och registrering gäller. Regionen har egen scoutkännedom och längre resor.
- Spelmodellen täcker inte verkliga alla ungdomsserier, individuella analytikeranställningar, fulla internationella kontraktsregler eller alla bonusklausuler. Skillnaden mellan observerat, spelberäknat och saknat underlag bevaras.
