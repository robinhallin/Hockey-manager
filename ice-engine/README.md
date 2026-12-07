# Ny ismotor: testversion 02

Det här är en separat motor, inte en uppdatering av den tidigare simuleringen. Ingen kod i karriären laddas eller ändras. Testtrupperna är exempel, inte en ny spelaruppdatering.

- Puck och spelare simuleras i 20 fasta steg varje sekund. Du kan spela samma seed igen med nya tränarval. Det som visas på isen är samma data som räknas i statistiken.
- Puckhållaren väljer mellan att bära, passa, skjuta och dumpa. Ytor och passningslinjer styr valet. Passningar kan brytas; mål, stolpträffar och räddningar avgörs ur puckbanan och spelarnas position.
- Avblåsningar, offside och icing stoppar matchklockan. En utvisning ger färre spelare tills den avtjänats. Energi påverkar farten, och byten följer din valda måltid och sker vid säkert puckinnehav eller avblåsning. Vid flygande byten går utespelarna av och på en i taget vid bänken. Vid icing måste samma spelare stanna. Målvakten kan blockera eller släppa retur.
- Hög press skickar två spelare på pucken i anfallszonen utan generell fartbonus. Skottförsök utanför målramen som målvakten tar hand om räknas inte som skott på mål. Fyra spelsätt och fyra kedjor kan bytas under matchen. Båda lagen redovisas med samma underlag period för period.

Detta är en 2D-testmatch över tre perioder. Den här versionen har förenklad icing utan hybridbedömning, ingen avvaktande offside, ingen övertid, ingen full karriärkoppling och inget färdigkalibrerat SHL-underlag. Skarpare kalibrering bör jämföra många matcher över olika lag och styrkor, inte bara ett genomsnitt.

## Kör
Öppna `ice-engine/index.html` från projektmappen, eller bygg en ensam offlinefil:
```sh
node ice-engine/build-preview.cjs Hockey-Manager-Ismotor-test.html
node --test new-ice-engine.test.cjs
node ice-engine/calibrate.cjs # 64 hela provmatcher med exempeltrupper
```

Motorn är oberoende av visningen. `Match.step()` tar ett helt antal fasta steg. `save()` och `Match.restore()` rundreser den isolerade klockan, pucken, spelarna, händelserna och slumptillståndet. Den nya sparstrukturen ska inte skrivas till nuvarande karriär utan en adapter och verifierad migrering.
