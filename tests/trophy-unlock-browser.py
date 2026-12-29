from playwright.sync_api import sync_playwright
from pathlib import Path
import json
root=Path.cwd()
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
 page.route('https://arcade.test/**',lambda r:r.fulfill(body='<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><button id="arcade-trophy-unlock-preview">Preview</button><div id="existing" role="dialog" aria-modal="true" hidden>Another dialog</div><div id="arcade-attract" role="dialog" aria-modal="true" hidden>Attract mode</div><div id="achievement-showcase-dialog" role="dialog" aria-modal="true" hidden>Collection</div><dialog class="trivia-dialog">Trivia</dialog></body></html>',content_type='text/html'))
 page.route('https://jrqzwlowxofnyqpmjgkg.supabase.co/**',lambda r:r.fulfill(body='{}',content_type='application/json',headers={'Access-Control-Allow-Origin':'*'}))
 page.goto('https://arcade.test/')
 page.add_style_tag(path=str(root/'trophy-unlock.css'))
 page.evaluate("""()=>{
  window.__mockAwards=[{id:'trophy:ABC',player:'ABC',type:'yes',name:'First Trophy',date:new Date().toISOString().slice(0,10),verified_at:new Date(Date.now()-30000).toISOString()},{id:'trophy2:ABC',player:'ABC',type:'yes',name:'Second Trophy',date:new Date().toISOString().slice(0,10),verified_at:new Date(Date.now()-10000).toISOString()},{id:'other:XYZ',player:'XYZ',type:'yes',name:'Other Trophy',date:new Date().toISOString().slice(0,10),verified_at:new Date().toISOString()}];
  window.arcadeReadFeed=async()=>({ok:true,json:async()=>({schema_version:1,awards:window.__mockAwards})});
  window.addEventListener('arcade-trophy-unlock-ready',()=>{document.getElementById('arcade-attract').hidden=true;});
  window.addAward=(id,name)=>window.__mockAwards.push({id,player:'ABC',type:'yes',name,date:new Date().toISOString().slice(0,10),verified_at:new Date().toISOString()});
  window.receivePush=()=>navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{type:'arcade-notification-received'}}));

  window.arcadePublicAchievementCatalog={yes:{emoji:'⚡',rarity:'epic',points:10,description:'Verified sample achievement.'}};
  window.arcadeUiSounds={playTrophy:()=>{window.soundCount=(window.soundCount||0)+1;return true;}};
  window.activate=()=>{window.__arcadeVerifiedPlayerPass={player:'ABC',source:'verified_session_restore'};window.dispatchEvent(new Event('arcade-player-pass-activated'))};
 }""")
 page.add_script_tag(path=str(root/'trophy-unlock.js'))
 assert not page.locator('#arcade-trophy-unlock').is_visible()
 page.evaluate("document.getElementById('existing').hidden=false;window.activate()")
 page.wait_for_timeout(300)
 assert not page.locator('#arcade-trophy-unlock').is_visible()
 page.evaluate("document.getElementById('existing').hidden=true")
 page.locator('#arcade-trophy-unlock').wait_for(state='visible',timeout=4000)
 assert page.locator('#arcade-unlock-title').inner_text()=='First Trophy'
 assert '1 more trophy' in page.locator('.arcade-unlock-queue').inner_text()
 page.evaluate("document.querySelector('#arcade-trophy-unlock').close()")
 page.locator('#arcade-trophy-unlock').wait_for(state='visible',timeout=3000)
 assert page.locator('#arcade-unlock-title').inner_text()=='First Trophy'
 # Temporary unknown-session verification must mask private data, not discard the award.
 page.evaluate("window.__arcadeVerifiedPlayerPass=null;window.dispatchEvent(new CustomEvent('arcade-player-pass-verification-started',{detail:{sameSession:false}}))")
 assert page.locator('#arcade-trophy-unlock').is_visible()
 assert page.locator('#arcade-unlock-title').is_hidden()
 assert page.locator('.arcade-unlock-continue').is_disabled()
 page.evaluate("window.activate()")
 assert page.locator('#arcade-unlock-title').is_visible()
 assert page.evaluate('window.soundCount')==1
 page.locator('.arcade-unlock-continue').tap()
 page.wait_for_timeout(300)
 assert page.locator('#arcade-unlock-title').inner_text()=='Second Trophy'
 page.locator('.arcade-unlock-continue').tap()
 assert not page.locator('#arcade-trophy-unlock').is_visible()
 saved=page.evaluate("JSON.parse(localStorage.getItem('arcade-trophy-unlocks-v1:ABC'))")
 assert saved['seen']==['trophy:ABC','trophy2:ABC']
 assert page.evaluate('window.soundCount')==2
 page.evaluate("window.__arcadeVerifiedPlayerPass=null;window.dispatchEvent(new Event('arcade-player-pass-verification-started'));window.activate()")
 page.wait_for_timeout(300)
 assert not page.locator('#arcade-trophy-unlock').is_visible()
 page.locator('#arcade-trophy-unlock-preview').tap()
 assert 'TEST LAB' in page.locator('.arcade-unlock-queue').inner_text()
 page.locator('.arcade-unlock-continue').tap()
 assert page.evaluate("JSON.parse(localStorage.getItem('arcade-trophy-unlocks-v1:ABC')).seen.length")==2
 # A real arrival hint while the app is already open must not wait for polling.
 page.evaluate("document.getElementById('arcade-attract').hidden=false;window.addAward('new:ABC','Foreground Trophy');window.receivePush()")
 page.locator('#arcade-trophy-unlock').wait_for(state='visible',timeout=3000)
 assert page.locator('#arcade-unlock-title').inner_text()=='Foreground Trophy'
 assert page.locator('#arcade-attract').is_hidden()
 assert page.evaluate('window.soundCount')==4
 page.locator('.arcade-unlock-continue').tap()
 # A read-only trophy gallery must not swallow a celebration.
 page.evaluate("document.getElementById('achievement-showcase-dialog').hidden=false;window.addAward('gallery:ABC','Gallery Trophy');window.receivePush()")
 page.locator('#arcade-trophy-unlock').wait_for(state='visible',timeout=3000)
 assert page.locator('#arcade-unlock-title').inner_text()=='Gallery Trophy'
 page.locator('.arcade-unlock-continue').tap()
 assert page.locator('#achievement-showcase-dialog').is_visible()
 page.evaluate("document.getElementById('achievement-showcase-dialog').hidden=true;const q=document.querySelector('.trivia-dialog');q.dataset.triviaState='playing';q.showModal();window.addAward('quiz:ABC','Trivia Trophy');window.receivePush()")
 page.wait_for_timeout(500)
 assert page.locator('#arcade-trophy-unlock').is_hidden()
 page.evaluate("document.querySelector('.trivia-dialog').dataset.triviaState='finished'")
 page.locator('#arcade-trophy-unlock').wait_for(state='visible',timeout=3000)
 assert page.locator('#arcade-unlock-title').inner_text()=='Trivia Trophy'
 page.locator('.arcade-unlock-continue').tap()
 page.evaluate("document.querySelector('.trivia-dialog').close();window.receivePush()")
 page.wait_for_timeout(500)
 assert page.locator('#arcade-trophy-unlock').is_hidden()
 assert page.evaluate("JSON.parse(localStorage.getItem('arcade-trophy-unlocks-v1:ABC')).seen.length")==5
 # Reproduce the real DON admin mount on the active public Player Pass.
 page.evaluate("""()=>{window.__arcadeVerifiedPlayerPass=null;window.dispatchEvent(new Event('arcade-player-pass-verification-failed'));window.addAward('admin:ABC','Operator Mount Trophy');}""")
 src=(root/'player-pass-ui.js').read_text().replace('export function mountPlayerPass','function mountPlayerPass')
 page.evaluate(r"""src=>{
  const mount=new Function(src+'\nreturn mountPlayerPass;')();
  const publicHost=document.createElement('div'),adminHost=document.createElement('div');
  document.body.append(publicHost,adminHost);
  let callbacks=new Set(), calls=0, delayRole=false, roleResolve, session={access_token:'mock',user:{id:'mock-user'}};
  const supabase={auth:{getSession:async()=>({data:{session}}),onAuthStateChange:cb=>{callbacks.add(cb);return {data:{subscription:{unsubscribe:()=>callbacks.delete(cb)}}}}},rpc:async()=>{calls++;if(delayRole)await new Promise(r=>roleResolve=r);return {data:{iscored_handle:'ABC',is_admin:true}}}};
  const opts={supabase,handles:['ABC'],endpoint:'https://arcade.test',getTurnstileToken:async()=>''};
  mount({...opts,host:publicHost});
  window.operatorMount=()=>mount({...opts,host:adminHost,operatorHost:adminHost,operatorEnabled:true,operatorOnly:true,operatorSupabase:supabase}).remove();
  window.passCalls=()=>calls;
  window.authCallbacks=()=>callbacks.size;
  window.repeatSignIn=()=>callbacks.forEach(cb=>cb('SIGNED_IN',session));
  window.checkRole=()=>{delayRole=true;callbacks.forEach(cb=>cb('TOKEN_REFRESHED',session));};
  window.finishCheck=()=>{delayRole=false;roleResolve();};
  window.signOut=()=>{session=null;callbacks.forEach(cb=>cb('SIGNED_OUT',null));};
 }""",src)
 page.locator('#arcade-trophy-unlock').wait_for(state='visible',timeout=3000)
 assert page.locator('#arcade-unlock-title').inner_text()=='Operator Mount Trophy'
 assert page.locator('.arcade-unlock-continue').is_disabled()
 calls=page.evaluate('window.passCalls()')
 sounds=page.evaluate('window.soundCount')
 page.evaluate("window.operatorMount();window.repeatSignIn()")
 page.wait_for_timeout(1300)
 assert page.evaluate('window.passCalls()')==calls
 assert page.evaluate('window.authCallbacks()')==1
 assert page.locator('#arcade-unlock-title').inner_text()=='Operator Mount Trophy'
 assert page.evaluate('window.soundCount')==sounds
 assert page.locator('#player-pass-admin-handle').count()==1
 page.evaluate('window.checkRole()')
 page.locator('#arcade-trophy-unlock[data-identity-check=same]').wait_for()
 assert page.locator('#arcade-unlock-title').is_visible()
 assert page.locator('.arcade-unlock-continue').is_disabled()
 page.evaluate('window.finishCheck()')
 page.locator('.arcade-unlock-continue').tap()
 assert page.locator('#arcade-trophy-unlock').is_hidden()
 page.evaluate("window.addAward('signout:ABC','Sign-out Trophy');window.receivePush()")
 page.locator('#arcade-trophy-unlock').wait_for(state='visible',timeout=3000)
 page.evaluate('window.signOut()')
 page.locator('#arcade-trophy-unlock').wait_for(state='hidden')
 assert 'signout:ABC' not in page.evaluate("JSON.parse(localStorage.getItem('arcade-trophy-unlocks-v1:ABC')).seen")
 # Real CSS: regular Divine Artifacts have identical geometry/colors; Platinum alone spans the grid.
 csspage=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,reduced_motion='reduce')
 csspage.set_content('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="achievement-showcase-dialog"><div class="achievement-gallery-grid">'+''.join('<article class="achievement-tile achievement-rarity-divine achievement-tile-earned" data-achievement-id="'+key+'"><button class="achievement-tile-toggle"><span class="achievement-tile-glyph">🏆</span><span class="achievement-tile-name">Trophy</span></button></article>' for key in ['divine_platinum','divine_golden_god','trivia_year_platinum'])+'</div></div>')
 csspage.add_style_tag(path=str(root/'style.css'))
 values=csspage.evaluate("""()=>[...document.querySelectorAll('.achievement-tile')].map(el=>{
  const s=getComputedStyle(el);return {border:s.borderTopWidth,background:s.backgroundImage,grid:s.gridColumn,glyph:getComputedStyle(el.querySelector('.achievement-tile-glyph')).fontSize,width:el.getBoundingClientRect().width};
 })""")
 assert values[1]==values[2],values
 assert values[0]['border']=='6px' and values[1]['border']=='4px',values
 assert values[0]['width']>values[1]['width'],values
 print('PASS: mobile popup, verified identity, modal deferral, sequential unlocks, local acknowledgement, test preview')
 b.close()
