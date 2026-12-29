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
 print('PASS: mobile popup, verified identity, modal deferral, sequential unlocks, local acknowledgement, test preview')
 b.close()
