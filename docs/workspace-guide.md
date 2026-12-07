# En röd tråd i Hockey Manager

Spelaren ska alltid kunna svara på tre frågor: **Var är jag? Vad väljer jag mellan? Vad händer när jag väljer?** Ändringarna gäller det klassiska karriärgränssnittet och återanvänder matchmotorn, de befintliga besluten och samma sparformat.

| Område | Testa i spelet |
| --- | --- |
| Klubbkontoret | Byt mellan kontoret, kalendern och inkorgen. Planera ett träningspass och se när belastningen är fast. Filtrera sedan inkorgen utan att flytta speldatumet. |
| Laget | Sök på `lindstrom`, lägg till positionsfilter och ta bort bara det filtret. Byt till Kontrakt utan att röra truppen. |
| Taktik | Byt målvaktsplan och läs effekten. Navigera mellan 5 mot 5, PP, BP och matchtrupp. Se vald spelform och de faktiska lagorderna. |
| Omklädningsrum | Välj lagkapten i rollfiltret. Öppna Relationer & faddrar och kontrollera att rätt vy är markerad. |
| Utveckling | Jämför utveckling över 90 dagar. Gå vidare till juniorernas kalender eller Medicinskt team. Spelarlistan får plats även när spelarens underlag visas under den. |
| Rekrytering | Växla mellan Spelarsök, Scoutkontoret och Bevakning. Ta bort ett filter i taget eller öppna budgeten via Genvägar. |
| Klubben | Gå från ekonomi till transaktioner, filtrera efter kategori och växla till personal, styrelse och tränarprofil. |
| Världen | Filtrera mellan grundserie och slutspel i ligastatistiken. Växla mellan ligor, landslag, NHL och säsongshistorik. |
| Matcher | Byt mellan kommande matcher och resultat. Öppna matchrapporter och sök sedan fram ett motståndarlag, till exempel `frolunda`. |
| Sparfiler & inställningar | Spara, exportera och välj spelvy på samma ställe. Byten av vy ändrar inte karriärdata. |

## Regler för nya kontroller

- En **flik** byter arbetsuppgift eller vy. Visa vilken som är vald; piltangenter flyttar fokus och Enter öppnar fliken.
- Ett kort **val** visas direkt som knappar, exempelvis träningsbelastning eller grundserie/slutspel. Ett långt val använder en namngiven rullista. För de längsta listorna går det att söka utan att först byta det aktuella valet.
- Namn ska kunna hittas även utan svenska tecken. Behåll riktiga namn i spelet.
- **Filter** ändrar vad som visas, inte karriären. Visa aktiva filter där spelaren annars kan undra varför en rad saknas. Bekräfta först om spelets ordinarie åtgärd kräver det.
- Behåll samma område när en spelarprofil öppnas. Tillbaka återställer urval, vald spelare och relevant listposition. En genväg ska öppna rätt arbetsyta, aldrig skicka ett bud eller spela fram en dag.

Webbkontrollerna i `scripts/workspace-browser-checks.cjs` provar val i samtliga huvudområden. Windows-flödet kör samma test. `scripts/usability-browser-checks.cjs` öppnar dessutom kalender, inkorg, rapporter och inställningar i skärmbildsloopen.
