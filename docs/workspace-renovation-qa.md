# Gemensamt gränssnitt – kvalitetssäkring

## Reproducerbara kontroller
- `scripts/check-workspace-shell.py`: huvudmeny, fast undermeny, sökning,
  Back/Forward, datum och arbetsyta. Sju vyer i fem PC-upplösningar och vid 390 px.
- `scripts/check-workspace-design-system.py`: kontrastvänlig klubbaccent för HV71
  och Frölunda mot gemensamma statusfärger, tre tabelltätheter och återladdning.
- `scripts/check-workspace-templates.py`: översikt, databas, profil, inkorg,
  taktik och båda matchmotorernas vyer med riktiga karriärdata.
- `scripts/check-workspace-usability.py`: sparade truppkolumner, högerklick,
  kortkommandon och återgång från klubbprofil till samma rekryteringsurval,
  sortering, spelare och scrollposition.
- `scripts/check-workspace-migration.py`: 39 vägar i varje storlek:
  1366×768, 1920×1080, 2560×1440, 3440×1440, 3840×2160 samt 390×844.
  Varje väg ska ha rubrik och exakt en undermeny och global sökning.
  Desktopmenyn får inte klippas och sidan får inte spilla i sidled.
  Skärmbilder sparas med upplösning och vy i filnamnet. Matrisen fångade
  sidscroll från ett för brett formulär på mobil, en onödigt smal kalender på
  stora skärmar och ett överdimensionerat klubbmärke i motståndsrapporten.
  Måtten kontrolleras på nytt när skriptet körs.

Kontrollerna körs i en ren testkarriär. Sparfiler läses inte från användarens
webbläsare. Automatiken kontrollerar inte läsbarheten hos varje tabellvärde;
granska skärmbilderna och öppna även vänster- och högerlägen i profiler när
innehållet ändras.

## Följdarbete
Klassiska arbetsytor delar nu navigation, typografi, sidhuvuden och mallar.
Tränaröversikten, klubbhusets rum och själva matchen är fortfarande egna
presentationslägen; de har provspelats men inte ersatts. Sparade kolumner
gäller truppen; flyttbara kolumnbredder, fritt utbytbara hempaneler och
fullständiga snabbmenyer för klubbar är inte del av denna renovering.
