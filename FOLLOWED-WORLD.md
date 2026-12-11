# Ligavärld: Sverige och Schweiz
Vid ny svensk karriär kan du välja **Sverige + Schweiz** i klubbvalet.
SHL och Hockeyallsvenskan förblir spelbara. 14 National League-klubbar
med befintliga schweiziska starttrupper blir följbara i samma sparfil. Inga
befintliga karriärer ändras. Den separata schweiziska karriären finns kvar.

Sveriges omgångsnummer och slutspel är oförändrade. Schweiz har en egen
matchkalender och registrerar sina resultat, statistik och scoutingunderlag
när nästa kalenderdag börjar. Spelschemat är genererat. Slutspelet har
schweiziskt play-in med sammanlagda mål och fortsatt spel i bäst av sju.
Ställningen och mästaren sparas i ligans historik vid säsongsbytet.

**Världen → Ligor → National League → Matcher** visar senaste resultat och
kommande matcher. Filtrera på exempelvis HC Davos, öppna en poängspelare
och gå till hans scoutunderlag eller **Avtal & värvning**. Klubben deltar
i samma AI- och transferledger som svenska klubbar. Vyn **Övergångar** visar
affärer ur den gemensamma historiken, utan en andra registrering.

Att ta över en schweizisk klubb i den gemensamma karriären ingår inte ännu.
Schweiziska löner, budgetar och avtal är spelantaganden i SEK, som i den
befintliga schweiziska karriären. Inget kval till Swiss League simuleras.

## Stage 2: Liiga

At Swedish career selection choose **Sverige + Finland** or **Sverige + Schweiz +
Finland**. The Finnish league is followable, not a coaching destination. Existing
saves remain unchanged. Världen → Ligor → Liiga provides standings, club-filtered
results with linked scorers, playoffs, shared transfer history and archived standings.
A Liiga player can be scouted with the same match evidence and signed through the
same market as a Swedish or Swiss player.

The first season uses 17 clubs, 544 fixtures (64 per team), eight fixtures and
one bye per Finnish round, and simulated match dates. The top four qualify directly
for the quarter-finals, seeds 5–12 meet in best-of-five series, quarters are also
best of five and semifinals/final are best of seven. The bottom three leave the
top tier after 2026/27. The same clubs, contracts and player identities stay in
the transfer world, but their new division is not simulated. Later top-tier seasons
use a 14-team, 52-game game model; no later promotion/relegation is inferred. Source:
[Liiga's 2026/27 competition announcement](https://liiga.fi/fi/uutiset/liiga-tiedottaa-kaudella-2026-27-ei-pelata-playouteja).

The offline runtime pack uses the project’s dated official player-list snapshot:
515 records, 22 removed, one missing position excluded; 492 roster candidates.
The Swedish Lukas Zetterberg candidate is already marked removed in the Finnish
source. Exact cross-list checks against the Swiss snapshot found no shared active
player; the two matches in North American *evidence* are not simulated as active
North American roster duplicates. The source does not establish registration,
current contracts, precise forward positions or transfer restrictions; scouting,
salaries and contracts are simulation results or estimates. No Czech or Finnish
second-tier competitions are included. Regenerate with `node scripts/build-liiga-data.cjs`.

## Stage 3: Tipsport Extraliga

At Swedish career selection opt in with **Följ också Tjeckiens Extraliga**.
It can run beside Sweden alone or with Switzerland and/or Finland. Existing
saves retain their selections. The 14 Czech club identities come from the
project's reviewed club catalogue. A separate results-only simulation creates
a 52-game season on the shared calendar, with club filters, standings, playoffs
and annual standings archives. It never writes to the player database, jobs,
transfer market, or Swedish fixture cursor. The dates and club strength are game
estimates, not real fixtures or imported results.

The top four enter the quarterfinals, seeds 5–12 meet in best-of-five series,
with best-of-seven from the quarterfinals. The real qualification series versus
Maxa liga is deferred; the lower tier and Czech rosters are not simulated.
Source: [APK LH's competition announcement](https://www.apklh.cz/article/na-kridlech-noveho-hlavniho-partnera-navraty-hvezd-i-jubileum-tipsport-extraliga-vstupuje-do-nove-sezony).

Czech standings use overall goal difference/goals during play and the final tied
clubs' head-to-head mini-table before overall goal totals, per [Articles 416–417](https://www.apklh.cz/files/documents/1789455903_2026-2027-herni-rad-a5.pdf#page=24).
Early play-in matches can be decided on penalties; a deciding fifth game and
later rounds use sudden death. An exact tie after all numeric comparisons stays
in stable order instead of simulating a special deciding match.
