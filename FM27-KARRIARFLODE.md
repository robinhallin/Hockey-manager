# Hockey Manager: från truppbygge till match

Inspirerat av [Football Manager 27:s offentliga funktionsöversikt](https://www.footballmanager.com/fm27/features). Inga externa speltillgångar används.

1. Truppbygget låser bara säsonger som det nya avtalet faktiskt täcker. En äldre felaktig låsning kan öppnas om den sparade registreringen och avtalslängden bekräftar felet.
2. En scoutorder från en fokuserad kandidat behåller roll, säsong och fokus. Generella order påverkas inte.
3. Jämför med egna centrar med relevanta avtal och visa rollintervallen utan att utlova en säker rangordning.
4. Från lagplanen går du till rätt centerplats eller boxplayenhet utan automatiska spelarbyten.
5. När tio tävlingsmatcher är registrerade kommer en uppföljning i spelets inkorg som öppnar rätt säsong.
6. Följ upp enskilda matcher och öppna sparade analyser från lagplanen. Saknade mätningar anges som saknade, inte som noll.
7. Motståndsrapporten leder till den taktiska vy som stödjs av underlaget, utan att välja taktik åt dig.
8. Ligapuls visar hela matchdagen i den valda ligan och öppnar matchrapporter där de finns.
9. Testa svensk karriär genom en hel säsong och återladdning efter säsongsskiftet, med ett faktiskt signerat testkontrakt i nästa säsongs centerplan.
10. Testa hela flödet på bred och smal skärm samt med tangentbord. Tillbaka från matchanalysen öppnar matchlistan och återställer fokus på rätt knapp.

## Kontrollera lokalt

```sh
node --test center-build.test.cjs recruitment-focus.test.cjs world-league-pulse.test.cjs
python scripts/check-recruitment-focus.py
python scripts/check-center-build.py
python scripts/check-world-league-pulse.py
CAREER_CENTER_BUILD=1 CAREER_SEASONS=1 node scripts/career-long-run.cjs
```

Webbläsartesterna kräver Playwright och Chromium. De använder tillfälliga karriärer och skriver inte i spelarens egna sparfiler. Säsongstestet kör karriärens ordinarie kalender och lagresultat i bakgrunden; det är inte ett manuellt genomspel av varje match.
