const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const {buildMultiplayerRecord}=await import('./supabase/functions/fight-club-event/multiplayer-selection.mjs');
 const catalog=require('./fight-club-multiplayer-catalog.json');
 const players=['DON','FO','GPS','KAK','POD','VJG','RDG','SPC'];
 function round(name,format,n){
  const game=catalog.games.find(g=>g.name===name);
  const profile=game.profiles.find(p=>p.format===format&&p.attendance.includes(n)&&p.readiness==='dry_run');
  return buildMultiplayerRecord({game,profile:{...profile,production_enabled:true},attendance:n},players.slice(0,n),x=>x);
 }
 const legacy={event_id:'king',event_name:'King of the Arcade',status:'completed',order:players.slice(0,6),participants:players.slice(0,6),teams:[],games:[{name:'Joust'}],winner:'DON',winners:['DON']};
 const monster=round('Rampage','themed_battles',6);
 const coop=round('Mario Bros.','co_op',4);
 const frenemies=round('Mario Bros.','frenemies',4);
 const frenzy=round('Warlords','multiplayer_frenzy',4);
 const doubles=round('Pong Doubles','head_to_head',4);
 const party=round('Gauntlet','themed_battles',8);
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:320,height:700},isMobile:true,hasTouch:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{background:#160d20;color:white;font-family:sans-serif}button,select{font:inherit}</style><main id="fight-club-live" hidden></main>');
  await page.evaluate(({legacy,monster,players})=>{
   const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
   const d=new Date(p.year+'-'+p.month+'-'+p.day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+3)%7);
   const week=d.toISOString().slice(0,10);
   window.arcadeThursdayChampion={event:'fight_club',week};
   window.test={event:{week,revision:1,record:legacy},calls:[],authorized:true,fail:false,delay:{},monster};
   window.confirm=()=>true;window.alert=x=>window.test.calls.push({alert:x});
   window.fetch=async (url,opt={})=>{
    const t=window.test;
    const response=(data,ok=true)=>({ok,json:async()=>data});
    if(url.startsWith('./legends.json'))return response({standings:players.map(player=>({player}))});
    if(!opt.body)return response({ok:true,events:[t.event]});
    const body=JSON.parse(opt.body);t.calls.push(body);
    if(body.action==='authorize')return response({ok:true,operator:t.authorized});
    if(body.action==='eligible'){
     const n=body.attendance;const fail=t.fail;
     await new Promise(r=>setTimeout(r,t.delay[n]||0));
     if(fail)return response({ok:false},false);
     return response({ok:true,choices:[{id:'king',label:'King of the Arcade'},...(n===6?[{id:'themed_battles',label:'Themed Battles'}]:n===4?[{id:'multiplayer_frenzy',label:'Multiplayer Frenzy'}]:[])],same_available:n===6});
    }
    const rec=t.event.record;
    if(body.action==='replay')rec.bonus_rounds=[t.monster];
    if(body.action==='bonus_finish'||body.action==='bonus_correct'){
     const r=rec.bonus_rounds.at(-1);r.status='completed';r.winner=body.winner;r.winners=r.teams.find(x=>x.id===body.winner).players;
    }
    if(body.action==='correct'){rec.winner=body.winner;rec.winners=[body.winner];}
    if(body.action==='end_night')rec.replay_closed=true;
    t.event.revision++;return response({ok:true,event:t.event});
   };
   window.fakeClient={auth:{getSession:async()=>({data:{session:{access_token:'fake-token'}}}),onAuthStateChange:fn=>window.authChange=fn}};
  },{legacy,monster,players});
  await page.addScriptTag({path:path.join(__dirname,'fight-club-console.js')});
  await page.getByText('King of the Arcade',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button').count(),0,'public has no controls');
  await page.evaluate(()=>window.arcadeMountFightClubAuth(window.fakeClient));
  await page.getByRole('button',{name:'PLAY AGAIN',exact:true}).waitFor();
  await page.getByRole('button',{name:'PLAY AGAIN',exact:true}).click();
  await page.getByRole('button',{name:'SAME EVENT — NEW GAMES'}).waitFor();
  const select=page.getByRole('combobox',{name:'Choose bonus event'});
  assert.deepEqual(await select.locator('option').allTextContents(),['King of the Arcade','Themed Battles']);
  // Responses can arrive out of order when the roster changes quickly.
  await page.evaluate(()=>{window.test.delay={5:350,4:10};});
  await page.getByRole('button',{name:'POD',exact:true}).click();
  await page.getByRole('button',{name:'VJG',exact:true}).click();
  await page.getByRole('option',{name:'Multiplayer Frenzy'}).waitFor({state:'attached'});
  await page.waitForTimeout(400);
  assert.deepEqual(await select.locator('option').allTextContents(),['King of the Arcade','Multiplayer Frenzy']);
  assert.equal(await page.getByRole('button',{name:'SAME EVENT — NEW GAMES'}).count(),0);
  await page.evaluate(()=>{window.test.fail=true;window.test.delay={};});
  await page.getByRole('button',{name:'POD',exact:true}).click();
  await page.getByRole('button',{name:'RETRY EVENT CHOICES'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'RANDOM EVENT'}).count(),0);
  await page.evaluate(()=>window.test.fail=false);
  await page.getByRole('button',{name:'RETRY EVENT CHOICES'}).click();
  await select.waitFor();
  await page.getByRole('button',{name:'VJG',exact:true}).click();
  await page.getByRole('option',{name:'Themed Battles'}).waitFor({state:'attached'});
  await select.selectOption('themed_battles');
  await page.getByRole('button',{name:'CHOOSE EVENT'}).click();
  await page.getByText('Monster Bash',{exact:true}).waitFor();
  await page.getByText('How to play',{exact:true}).waitFor();
  assert.match(await page.locator('#fight-club-live').innerText(),/Heat 1: DON \(George\) \/ FO \(Lizzie\) \/ GPS \(Ralph\)/);
  assert.match(await page.locator('#fight-club-live').innerText(),/OFFICIAL CHAMPION: DON/);
  await page.getByRole('button',{name:/Team George —/}).click();
  await page.getByText(/WINNER: Team George/).waitFor();
  await page.getByRole('button',{name:/Team Lizzie —/}).click();
  await page.getByText(/WINNER: Team Lizzie/).waitFor();
  // Correct official separately without changing the bonus winner.
  await page.getByRole('button',{name:'FO',exact:true}).click();
  await page.getByText('OFFICIAL CHAMPION: FO',{exact:true}).waitFor();
  await page.getByRole('button',{name:'END FIGHT CLUB'}).click();
  await page.getByText('Fight Club has ended for tonight.').first().waitFor();
  assert.equal(await page.getByRole('button',{name:'PLAY AGAIN',exact:true}).count(),0);
  const calls=await page.evaluate(()=>window.test.calls);
  assert.ok(calls.some(c=>c.action==='replay'&&c.mode==='choose'&&c.event_id==='themed_battles'&&c.players.length===6));
  assert.ok(calls.some(c=>c.action==='bonus_finish'&&c.winner==='team1'));
  assert.ok(calls.some(c=>c.action==='bonus_correct'&&c.winner==='team2'));
  // Render immutable records for each new mode, including named variants and team/heat separation.
  await page.evaluate(()=>{window.test.authorized=false;window.authChange();});
  // Supabase auth notifications schedule reauthorization asynchronously. Wait for
  // the operator controls to actually disappear before changing public records.
  await page.waitForFunction(()=>document.querySelectorAll('#fight-club-live button').length===0);
  for(const [r,expected] of [[coop,'Teams'],[frenemies,'Opening groups'],[frenzy,'Four-Way Frenzy'],[doubles,'2 vs. 2'],[party,'Adventuring Party']]){
   await page.evaluate(r=>{window.test.event={...window.test.event,revision:window.test.event.revision+1,record:r};window.dispatchEvent(new Event('focus'));},r);
   await page.getByText(expected,{exact:true}).waitFor();
   assert.match(await page.locator('#fight-club-live').innerText(),/Qualification \/ winning/);
   assert.equal(await page.getByRole('button').count(),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow at 320px');
  }
  assert.deepEqual(errors,[]);
  console.log('Fight Club console: real Chromium, 320px viewport, six multiplayer records, public/operator roles, eligibility races, retry, bonus and official correction, close passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
