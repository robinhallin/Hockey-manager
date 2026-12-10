'use strict';
const assert=require('node:assert/strict');

async function checkAllWorkspaces(page){
 await page.evaluate(()=>{
  // Presentation defaults are not reset by the preceding smoke scenarios.
  Object.assign(lockerUI,{tab:'situation',query:'',group:'all',filter:'all',detail:null});
  Object.assign(squadUI,{tab:'status',query:'',position:'all',status:'all'});
  Object.assign(developmentUI,{tab:'players',period:'baseline',detail:false,drawer:null});
  Object.assign(clubUI,{ledgerCategory:'all',role:'all',drawer:null});
  Object.assign(recruitHub,{drawer:null,market:'all'});
  inboxUI.filter='all';
  render();
 });
 const nav=page.getByRole('navigation',{name:'Spelets huvudområden'});
 const main=name=>nav.getByRole('button',{name,exact:true});
 const content=page.locator('#content');
 const current=()=>nav.locator('[aria-current="page"]').innerText();
 const view=(group,name)=>page.getByRole('navigation',{name:group,exact:true}).getByRole('button',{name,exact:true});
 const date=await page.evaluate(()=>state.calendar.date);
 const balance=await page.evaluate(()=>state.money);
 const composition=await page.evaluate(()=>JSON.stringify(state.lines));
 const route=()=>page.evaluate(()=>state.page);
 await main('Hem').click();
 await main('Hem').focus();await page.keyboard.press('ArrowRight');
 assert.equal(await main('Trupp').evaluate(el=>document.activeElement===el),true);
 await page.keyboard.press('ArrowLeft');await page.keyboard.press('Enter');
 await view('Hem','Kalender').click();
 assert.equal(await route(),'calendar');
 await page.getByRole('button',{name:'Nästa månad',exact:true}).click();
 await page.getByRole('button',{name:'Idag',exact:true}).click();
 assert.equal(await page.evaluate(()=>calendarUI.date),date);
 const session=page.getByRole('combobox',{name:'Dagens träningspass',exact:true});
 if(await session.count()){
  await session.selectOption('skills');
  assert.equal(await session.evaluate(el=>document.activeElement===el),false,'programmatic selection does not force focus');
  const label=page.getByRole('group',{name:'Belastning',exact:true});
  await label.getByRole('button',{name:'Lätt',exact:true}).click();
  assert.equal(await label.getByRole('button',{name:'Lätt',exact:true}).getAttribute('aria-pressed'),'true');
 }
 await view('Hem','Inkorg').click();
 assert.equal(await current(),'Hem');
 await page.getByRole('navigation',{name:'Filtrera inkorgen'}).getByRole('button',{name:/^Olästa/}).click();
 assert.equal(await page.evaluate(()=>inboxUI.filter),'unread');

 await main('Trupp').click();
 const squadSearch=page.locator('#hm-squad-search');await squadSearch.fill('lindstrom');await squadSearch.press('Enter');
 assert.match(await page.locator('#squad-table-scroll tbody').innerText(),/Linus Lindström/);
 const status=page.getByRole('combobox',{name:'Position',exact:true});
 await status.focus();await status.selectOption('F');
 assert.equal(await status.evaluate(el=>document.activeElement===el),true);
 await page.getByRole('button',{name:'Ta bort filter: Forwards',exact:true}).click();
 assert.equal(await squadSearch.inputValue(),'lindstrom');
 await page.getByRole('button',{name:/^Ta bort filter: Spelare/}).click();
 assert.equal(await squadSearch.inputValue(),'');
 await view('Truppens tabellvy','Kontrakt').click();
 assert.equal(await view('Truppens tabellvy','Kontrakt').getAttribute('aria-pressed'),'true');

 await main('Taktik').click();
 await view('Taktikarbetsyta','5 mot 5').click();
 const goalie=page.getByRole('combobox',{name:'Målvaktsplan',exact:true});
 await goalie.selectOption('freeze');
 assert.equal(await goalie.inputValue(),'freeze');
 assert.match(await page.locator('#hm-tactics-goalie-hint').innerText(),/avblåsning/);
 await view('Taktikarbetsyta','PP').click();
 assert.equal(await view('Taktikarbetsyta','PP').getAttribute('aria-pressed'),'true');

 await main('Trupp').click();
 await view('Trupp','Omklädningsrum').click();
 const role=page.getByRole('combobox',{name:'Roll i gruppen',exact:true});
 await role.selectOption('captain');
 assert.equal(await content.locator('[data-locker-player]').count(),1);
 await view('Omklädningsrummets vyer','Roller & ledarskap').click();
 await view('Ledarskapets vyer','Relationer & faddrar').click();
 assert.equal(await view('Ledarskapets vyer','Relationer & faddrar').getAttribute('aria-pressed'),'true');

 await main('Utveckling').click();
 await page.getByRole('combobox',{name:'Jämför utveckling',exact:true}).selectOption('90');
 assert.equal(await page.evaluate(()=>developmentUI.period),'90');
 assert.ok(await page.locator('#development-scroll').evaluate(el=>el.clientHeight>=150),'development table has readable height');
 await view('Utveckling','Juniorer').click();
 await view('Utvecklingsvy','Kalender').click();
 assert.equal(await page.evaluate(()=>developmentUI.juniorTab),'calendar');
 await main('Trupp').click();
 await view('Trupp','Medicinskt').click();
 assert.equal(await route(),'medical');

 await main('Rekrytering').click();
 await view('Rekrytering','Spelarsök & scouting').click();
 const searchNav='Rekrytering';
 await view(searchNav,'Scoutkontoret').click();
 assert.equal(await page.evaluate(()=>state.recruitment.tab),'missions');
 await view(searchNav,'Rapporter & bevakning').click();
 assert.equal(await page.evaluate(()=>state.recruitment.tab),'shortlist');
 await view(searchNav,'Spelarsök & scouting').click();
 assert.ok(await content.locator('.rd-scroll').evaluate(el=>el.clientHeight>=150),'recruitment table has readable height');
 const related=content.locator('.hm-related');
 await related.locator('summary').click();
 await related.getByRole('button',{name:'Ledigt löneutrymme',exact:true}).click();
 assert.equal(await current(),'Klubb');
 await view('Klubbvy','Transaktioner').click();
 await page.getByRole('combobox',{name:'Typ av transaktion',exact:true}).selectOption({index:1});
 assert.notEqual(await page.evaluate(()=>clubUI.ledgerCategory),'all');
 await view('Klubb','Personal').click();
 await page.getByRole('combobox',{name:'Personalroll',exact:true}).selectOption('scout');
 assert.equal(await page.evaluate(()=>clubUI.role),'scout');
 await view('Klubb','Styrelse').click();assert.equal(await route(),'board');
 await view('Klubb','Stab & uppföljning').click();assert.equal(await route(),'staffReview');
 await main('Hem').click();
 await view('Hem','Min karriär').click();assert.equal(await route(),'manager');

 await main('Världen').click();
 await view('Världsnyheter','Min bevakning').click();
 assert.equal(await page.evaluate(()=>worldWatchUI.filter),'following');
 await view('Världen','Ligor & resultat').click();
 await view('Ligor och resultat','Spelarstatistik').click();
 await page.getByRole('group',{name:'Tävling',exact:true}).getByRole('button',{name:'Slutspel & kval',exact:true}).click();
 assert.equal(await page.evaluate(()=>leagueStatsUI.stage),'playoffs');
 await view('Världen','Landslag & JVM').click();
 assert.equal(await route(),'international');
 await view('Världen','NHL & draft').click();
 assert.equal(await route(),'nhl');
 await view('Världen','Säsong & historik').click();
 assert.equal(await route(),'season');

 await main('Hem').click();
 await view('Hem','Matchlista').click();
 await content.getByRole('button',{name:'Resultat',exact:true}).click();
 assert.equal(await page.evaluate(()=>matchesUI.fixtures),'played');
 await main('Taktik').click();
 await view('Taktik','Matchrapporter').click();
 assert.equal(await route(),'statistics');
 assert.equal(await page.getByRole('combobox',{name:'Matchrapport',exact:true}).isDisabled(),true);
 await view('Taktik','Motstånd').click();assert.equal(await route(),'opponents');
 const opponent=page.getByRole('combobox',{name:'Granska klubb',exact:true});
 await page.getByRole('searchbox',{name:'Sök motståndare',exact:true}).fill('frolunda');
 assert.equal(await opponent.locator('option:not([hidden])').filter({hasText:'Frölunda'}).count(),1);
 assert.ok(await opponent.locator('option[hidden]').count()>0);
 const clubName=await opponent.locator('option:not([hidden])').filter({hasText:'Frölunda'}).first().getAttribute('value');
 await opponent.selectOption(clubName);assert.equal(await opponent.inputValue(),clubName);
 await page.locator('.settings-item').click();assert.equal(await route(),'settings');
 assert.equal(await content.getByRole('heading',{name:'Sparfiler & inställningar',exact:true}).count(),1);
 assert.deepEqual(await page.evaluate(()=>[state.calendar.date,state.money,JSON.stringify(state.lines)]),[date,balance,composition]);
}
module.exports={checkAllWorkspaces};
