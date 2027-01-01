"""Browser regression for the passive Attract Mode. All live feeds are mocked."""
from datetime import datetime, timezone, timedelta
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import json
import base64
import shutil
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
NOW = datetime(2026, 12, 23, 18, 0, tzinfo=timezone.utc)
FIXTURE = """
<script>
window.fixtureBadges=[
 {player:'DON',active:true,badge:'missing'},
 {player:'SPC',active:true,badge:'missing'},
 {player:'BGR',active:false,badge:'missing'},
 {player:'GPS',active:true,badge:'hero'},
 {player:'BGR',active:false,badge:'hero'},
 {player:'DON',active:true,badge:'scumbag'},
 {player:'BGR',active:false,badge:'scumbag'},
 {player:'DON',active:true,badge:'missing'}
];
window.badgeCalls=0;
window.readGuyNightBadges=async()=>{
 window.badgeCalls++;
 if(window.failBadges)throw Error('unavailable');
 return window.fixtureBadges;
};
const originalFetch=window.fetch;
window.triviaFixture={
 state:'closed_week',valid_until:'2026-12-24T05:00:00Z',
 items:[
  {day:'2026-12-22',prompt:'What character was introduced in Donkey Kong?',answer:'Mario',fact:'The arcade character was initially known as Jumpman.'},
  ...[21,20,19,18,17,16].map(day=>({day:'2026-12-'+day,prompt:'Fixture question '+day,answer:'Fixture answer '+day,fact:'Fixture fact '+day}))
 ]
};
window.triviaRequests=[];
window.fetch=(path,opts)=>{
 if(String(path).includes('/trivia-yesterday')){
  window.triviaRequests.push(String(path));
  return Promise.resolve(new Response(JSON.stringify(window.triviaFixture),{status:200,headers:{'Content-Type':'application/json'}}));
 }
 return originalFetch(path,opts);
};
window.arcadeShowGameMarquee=(...args)=>{window.lastMarquee=args.slice(1,3);};
</script>
"""

def make_fixture(directory):
    html=(ROOT/'index.html').read_text()
    inline='\n'.join(line for line in html.splitlines() if
        line.startswith('.arcade-attract') or line.startswith('@keyframes arcade-attract-blink'))
    start=html.index('<div id="arcade-attract" class="arcade-attract"')
    end=html.index('<script src="trivia-attract.js?',start)
    overlay=html[start:end]
    (directory/'fixture.html').write_text(
        '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        '<style>*{box-sizing:border-box}body{margin:0;background:#080509;font-family:system-ui,sans-serif}'
        +inline+'</style><link rel="stylesheet" href="attract-visuals.css"></head><body>'
        '<input id="arcade-attract-enabled" type="checkbox"><button id="other">Play</button>'
        +overlay+FIXTURE+'<script src="trivia-attract.js"></script><script src="attract-extras.js"></script>'
        '<script src="attract-legends.js"></script><script src="attract-retro.js"></script><script src="attract-mode.js"></script></body></html>')
    for name in ['attract-mode.js','attract-extras.js','attract-legends.js','attract-retro.js','trivia-attract.js','attract-visuals.css',
                 'attract-fun-facts.json','iscored-game-tags.json','guy-night-rankings.json','arcade-olympics-history.json','epic-moments.js','epic-moments.css']:
        shutil.copy(ROOT/name,directory/name)
    (directory/'assets').mkdir()
    shutil.copy(ROOT/'assets/scumbag-alley.webp',directory/'assets/scumbag-alley.webp')
    shutil.copy(ROOT/'assets/scumbag-title.webp',directory/'assets/scumbag-title.webp')
    shutil.copy(ROOT/'assets/hero-plaza.webp',directory/'assets/hero-plaza.webp')
    shutil.copy(ROOT/'assets/hero-title.webp',directory/'assets/hero-title.webp')
    (directory/'player-portraits').mkdir()
    shutil.copy(ROOT/'player-portraits/DON.png',directory/'player-portraits/DON.png')
    shutil.copy(ROOT/'player-portraits/GPS.png',directory/'player-portraits/GPS.png')

def stage(page):
    return page.locator('#arcade-attract').get_attribute('data-attract-mode')

def go(page,ms):
    page.clock.run_for(ms)

def start(page,url):
    page.clock.install(time=NOW)
    page.clock.pause_at(NOW+timedelta(seconds=1))
    page.goto(url)
    assert page.locator('#arcade-attract').is_hidden()
    go(page,59999)
    assert page.locator('#arcade-attract').is_hidden()
    go(page,1)
    assert stage(page)=='logo'
    page.wait_for_timeout(200)
    for expected in ['crt','medals','player','trophy','intermission','challenge','trivia-yesterday']:
        go(page,8500)
        assert stage(page)==expected,(stage(page),expected)

def dimensions(page,selector):
    bounds=page.locator(selector).bounding_box()
    exitb=page.locator('#arcade-attract-exit').bounding_box()
    viewport=page.viewport_size
    assert bounds['x']>=0 and bounds['y']>=0,(selector,bounds)
    assert bounds['x']+bounds['width']<=viewport['width']+1,(selector,bounds,viewport)
    assert exitb['y']+exitb['height']<=viewport['height']+1,(selector,exitb,viewport)

def test(browser,url):
    page=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=1)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    start(page,url)
    assert page.locator('#attract-trivia-answer').inner_text()=='' and page.locator('#attract-trivia-answer-box').is_hidden()
    go(page,14999)
    assert page.locator('#attract-trivia-answer').inner_text()=='' and stage(page)=='trivia-yesterday'
    go(page,1)
    assert page.locator('#attract-trivia-answer').inner_text()=='Mario' and page.locator('#attract-trivia-answer-box').is_visible()
    go(page,8999)
    assert stage(page)=='trivia-yesterday'
    go(page,1)
    assert stage(page)=='fun-fact'
    assert page.locator('#attract-fact-game').inner_text()=='Pong'
    dimensions(page,'.attract-fact-card')
    go(page,15000)
    assert stage(page)=='duel'
    page.wait_for_timeout(150)
    assert page.evaluate('badgeCalls')==1
    go(page,8500)
    assert stage(page)=='wanted' and page.locator('#attract-wanted-name').inner_text()=='DON'
    page.wait_for_timeout(300)
    assert page.locator('#attract-wanted-portrait').is_visible()
    portrait_style=page.locator('#attract-wanted-portrait').evaluate("el=>({filter:getComputedStyle(el).filter,blend:getComputedStyle(el).mixBlendMode})")
    assert 'sepia(1)' in portrait_style['filter'] and portrait_style['blend']=='multiply'
    assert page.locator('#attract-wanted-badge').evaluate('el=>getComputedStyle(el).filter')=='none'
    dimensions(page,'.attract-wanted-poster')
    page.set_viewport_size({'width':1024,'height':600})
    dimensions(page,'.attract-wanted-poster')
    go(page,10000)
    assert stage(page)=='wanted' and page.locator('#attract-wanted-name').inner_text()=='SPC'
    page.wait_for_timeout(100)
    assert page.locator('#attract-wanted-fallback').is_visible()
    assert page.evaluate('badgeCalls')==1
    go(page,10000)
    assert stage(page)=='scumbag' and page.locator('#attract-scumbag-name').inner_text()=='DON'
    page.wait_for_timeout(300)
    assert page.locator('#attract-scumbag-portrait').is_visible()
    title=page.locator('.attract-scumbag-title img')
    assert title.get_attribute('alt')=='SCUMBAG OF THE WEEK'
    assert title.evaluate('el=>el.complete && el.naturalWidth>0')
    dimensions(page,'.attract-scumbag-title')
    assert page.locator('#attract-scumbag-portrait').evaluate('el=>getComputedStyle(el).filter')!='none'
    assert 'scumbag-alley.webp' in page.locator('.attract-scumbag-alley').evaluate('el=>getComputedStyle(el).backgroundImage')
    dimensions(page,'.attract-scumbag-alley')
    for vw,vh in [(390,844),(844,390)]:
        page.set_viewport_size({'width':vw,'height':vh})
        dimensions(page,'.attract-scumbag-alley')
        dimensions(page,'.attract-scumbag-title')
        card=page.locator('.attract-scumbag-card').bounding_box()
        name=page.locator('#attract-scumbag-name').bounding_box()
        can=page.locator('.attract-scumbag-can').bounding_box()
        assert card['y']<can['y'] and name['y']+name['height']<=can['y']+4,(card,name,can)
    go(page,10000)
    assert stage(page)=='hero' and page.locator('#attract-hero-name').inner_text()=='GPS'
    page.locator('#attract-hero-portrait').wait_for(state='visible',timeout=5000)
    assert page.locator('#attract-hero-portrait').evaluate('el=>getComputedStyle(el).filter')=='none'
    title=page.locator('.attract-hero-title img')
    assert title.get_attribute('alt')=='HERO OF THE WEEK' and title.evaluate('el=>el.complete && el.naturalWidth>0')
    assert 'hero-plaza.webp' in page.locator('.attract-hero-plaza').evaluate('el=>getComputedStyle(el).backgroundImage')
    for vw,vh in [(1024,600),(390,844),(844,390)]:
        page.set_viewport_size({'width':vw,'height':vh})
        dimensions(page,'.attract-hero-title')
        dimensions(page,'.attract-hero-plaza')
        dimensions(page,'.attract-hero-card')
        card=page.locator('.attract-hero-card').bounding_box()
        plaza=page.locator('.attract-hero-plaza').bounding_box()
        assert card['y']>=plaza['y'] and card['y']+card['height']<=plaza['y']+plaza['height'],(card,plaza)
    assert page.evaluate('badgeCalls')==1, 'All three reputation slides must share a single read'
    page.evaluate("window.fixtureBadges=[];window.dispatchEvent(new Event('arcade-guy-night-badges-changed'))")
    assert stage(page)=='hunters' and page.locator('#attract-wanted-name').inner_text()==''
    assert page.locator('#attract-scumbag-name').inner_text()=='' and page.locator('#attract-scumbag-portrait').is_hidden()
    assert page.locator('#attract-hero-name').inner_text()=='' and page.locator('#attract-hero-portrait').is_hidden()
    page.locator('#arcade-attract-exit').click()
    assert page.locator('#arcade-attract').is_hidden()
    assert not errors,errors
    page.close()
    print('PASS: idle, trivia timing, fact timing, active-only rotating posters, portrait fallback, immediate badge removal and exit')

    page=browser.new_page(viewport={'width':844,'height':390})
    start(page,url)
    page.evaluate('window.failBadges=true')
    go(page,24000)
    assert stage(page)=='fun-fact'
    dimensions(page,'.attract-fact-card')
    go(page,15000)
    page.wait_for_timeout(100)
    go(page,8500)
    assert stage(page)=='hunters',stage(page)
    page.close()
    print('PASS: unavailable badge feed skips posters; landscape fact fits')

    # A single scumbag may appear even without any wanted posters; use fallback if no portrait.
    page=browser.new_page(viewport={'width':390,'height':844})
    page.add_init_script("window.addEventListener('DOMContentLoaded',()=>{window.fixtureBadges=[{player:'SPC',badge:'scumbag',active:true},{player:'DON',badge:'scumbag',active:false}];});")
    start(page,url)
    go(page,24000)
    go(page,15000)
    page.wait_for_timeout(100)
    go(page,8500)
    assert stage(page)=='scumbag' and page.locator('#attract-scumbag-name').inner_text()=='SPC'
    page.wait_for_timeout(100)
    assert page.locator('#attract-scumbag-fallback').is_visible()
    go(page,9999)
    assert stage(page)=='scumbag'
    go(page,1)
    assert stage(page)=='hunters'
    page.close()
    print('PASS: single active scumbag, no wanted players, portrait fallback, 10s duration')

    # Hero only: skip the other reputation stages; never substitute inactive holders.
    page=browser.new_page(viewport={'width':390,'height':844})
    page.add_init_script("window.addEventListener('DOMContentLoaded',()=>{window.fixtureBadges=[{player:'SPC',badge:'hero',active:true},{player:'DON',badge:'hero',active:false}];});")
    start(page,url)
    go(page,24000)
    go(page,15000)
    page.wait_for_timeout(100)
    go(page,8500)
    assert stage(page)=='hero' and page.locator('#attract-hero-name').inner_text()=='SPC'
    page.wait_for_timeout(100)
    assert page.locator('#attract-hero-fallback').is_visible()
    go(page,9999)
    assert stage(page)=='hero'
    go(page,1)
    assert stage(page)=='hunters'
    assert page.evaluate('badgeCalls')==1
    page.close()
    print('PASS: independent hero, active-only badge, fallback and 10s duration')

    # An inactive collection ID is never rendered even when its fact remains in the file.
    page=browser.new_page(viewport={'width':390,'height':844})
    original=json.loads((ROOT/'iscored-game-tags.json').read_text())
    original['active_ids']=[x for x in original['active_ids'] if str(x)!='112573']
    page.route('**/iscored-game-tags.json',lambda route:route.fulfill(json=original))
    start(page,url)
    go(page,24000)
    assert stage(page)=='fun-fact' and page.locator('#attract-fact-game').inner_text()=='Donkey Kong'
    page.evaluate('window.fixtureBadges=[]')
    go(page,15000)
    page.wait_for_timeout(100)
    go(page,8500)
    assert stage(page)=='hunters'
    page.close()
    print('PASS: inactive games and empty badge list skipped')

def test_rival_embers(browser):
    # Isolate the actual home rival card and its original inline styles. No live requests.
    html=(ROOT/'index.html').read_text()
    css_start=html.index('/* Contained arcade fire:')
    css_end=html.index('</style>',css_start)
    card_start=html.index('<section id="arcade-duel-entry"')
    card_end=html.index('</section>',card_start)+len('</section>')
    page=browser.new_page(viewport={'width':390,'height':844})
    try:
        page.set_content('<html><head><style>body{margin:10px}'
                         +html[css_start:css_end]+'</style></head><body>'+html[card_start:card_end]+'</body></html>')
        card=page.locator('#arcade-duel-entry')
        layer=card.locator('.arcade-rival-embers')
        assert layer.get_attribute('aria-hidden')=='true'
        assert layer.locator('i').count()==16 and layer.locator('.rival-spark').count()==4
        assert layer.evaluate("el=>getComputedStyle(el).pointerEvents")=='none'
        assert layer.locator('i').first.evaluate("el=>getComputedStyle(el).animationName")=='arcade-rival-ember-rise'
        assert card.evaluate("el=>getComputedStyle(el).overflow")=='hidden'
        link=card.locator('a')
        assert link.get_attribute('href')=='./duel.html'
        assert link.evaluate("el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('a')===el;}")
        before=card.bounding_box()
        card.evaluate("el=>el.classList.add('arcade-fx-offscreen')")
        assert layer.locator('i').first.evaluate("el=>getComputedStyle(el).animationPlayState")=='paused'
        card.evaluate("el=>el.classList.remove('arcade-fx-offscreen')")
        page.evaluate("document.documentElement.classList.add('arcade-scroll-active')")
        assert layer.locator('i').first.evaluate("el=>getComputedStyle(el).animationPlayState")=='paused'
        page.evaluate("document.documentElement.classList.remove('arcade-scroll-active')")
        assert layer.locator('i').first.evaluate("el=>getComputedStyle(el).animationPlayState")=='running'
        page.emulate_media(reduced_motion='reduce')
        assert layer.evaluate("el=>getComputedStyle(el).display")=='none'
        after=card.bounding_box()
        assert abs(before['height']-after['height'])<1,(before,after)
    finally:
        page.close()
    print('PASS: rival cinders/sparks, preserved link/height, offscreen, scroll and reduced-motion controls')

def test_legends_hub_border(browser):
    # Use the actual art and filter in an isolated fixture; no live site interactions.
    html=(ROOT/'index.html').read_text()
    start=html.index('<style id="legends-hub-stage1a">')
    end=html.index('</style>',html.index('<style id="legends-hub-stage1b">',start))+len('</style>')
    styles=html[start:end]
    svg_start=html.index('<svg aria-hidden="true" width="0" height="0" style="position:absolute;pointer-events:none"><defs><filter id="legends-hub-border-thicken"')
    svg=html[svg_start:html.index('</svg>',svg_start)+len('</svg>')]
    summary_start=html.index('<summary class="legends-hub-portal legends-hub-artwork">')
    summary=html[summary_start:html.index('</summary>',summary_start)+len('</summary>')]
    art='data:image/webp;base64,'+base64.b64encode((ROOT/'assets/legends-hub-green-rounded.webp').read_bytes()).decode()
    page=browser.new_page(viewport={'width':390,'height':844})
    try:
        page.set_content(('<html><head><style>*{box-sizing:border-box}body{margin:10px;background:#10101c}</style>'
                         +styles+'</head><body>'+svg+'<section class="legends-hub-section"><details class="legends-hub-entry">'
                         +summary+'</details></section></body></html>').replace('assets/legends-hub-green-rounded.webp?v=20261206',art))
        card=page.locator('.legends-hub-artwork')
        card.locator('img').evaluate('el=>el.decode()')
        assert '#legends-hub-border-thicken' in card.evaluate("el=>getComputedStyle(el,'::before').filter")
        assert card.evaluate("el=>getComputedStyle(el,'::before').pointerEvents")=='none'
        assert card.evaluate("el=>getComputedStyle(el,'::before').clipPath").startswith('polygon(evenodd')
        assert '#legends-hub-subtitle-mint' in card.evaluate("el=>getComputedStyle(el,'::after').filter")
        # Compare the rendered source-colored ring to the original, while confirming
        # that the central title and subtitle pixels are exactly the same.
        disabled=page.add_style_tag(content='.legends-hub-artwork::before{display:none!important}')
        baseline=base64.b64encode(card.screenshot(animations='disabled')).decode()
        disabled.evaluate('el=>el.remove()')
        thicker=base64.b64encode(card.screenshot(animations='disabled')).decode()
        metrics=page.evaluate("""async ([a,b])=>{
          async function pixels(s){const img=new Image();img.src='data:image/png;base64,'+s;await img.decode();const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);return {w:c.width,h:c.height,p:ctx.getImageData(0,0,c.width,c.height).data}}
          const x=await pixels(a),y=await pixels(b);if(x.w!==y.w||x.h!==y.h)throw Error('layout changed');
          let centerChanges=0,before=0,after=0;
          for(let j=0;j<x.h;j++)for(let i=0;i<x.w;i++){const k=(j*x.w+i)*4;
            if(i>x.w*.12&&i<x.w*.88&&j>x.h*.30&&j<x.h*.66&&[0,1,2,3].some(c=>x.p[k+c]!==y.p[k+c]))centerChanges++;
            if(i>x.w*.25&&i<x.w*.75&&j>x.h*.035&&j<x.h*.14){if(Math.max(x.p[k],x.p[k+1],x.p[k+2])>100)before++;if(Math.max(y.p[k],y.p[k+1],y.p[k+2])>100)after++;}
          }return {centerChanges,before,after};
        }""",[baseline,thicker])
        assert metrics['centerChanges']==0,metrics
        assert metrics['after']>metrics['before'],metrics
        card.click()
        assert card.locator('..').get_attribute('open') is not None
        print('PASS: original title/subtitle pixels, thicker source-colored inner border, click behavior',metrics)
    finally:
        page.close()


def test_unified_legends_hub(browser, url):
    """Real Hub markup, renderer and social dialogs; all service calls are fake."""
    html=(ROOT/'index.html').read_text()
    start=html.index('<div hidden class="legends-hub-compat"')
    end=html.index('</details></section><section class="thursday-challenge"',start)
    markup=html[start:end].removesuffix('</div>')
    script=(ROOT/'script.js').read_text()
    social=script[script.index('/* Medal Club social reactions.'):script.index('/* Trophy Hunters: read-only leaderboard')]
    start=html.index('<script id="legends-unified-activity-script">')+len('<script id="legends-unified-activity-script">')
    unified=html[start:html.index('</script>',start)]
    mock="""
    window.testWrites=[];
    window.arcadeFormatScore=x=>String(x.score);
    window.arcadeVisiblePoll=(fn)=>({initial:Promise.resolve().then(fn),refresh:()=>fn()});
    window.arcadeReadFeed=async path=>({ok:true,json:async()=>path==='medals.json'?{alerts:[{id:456,player:'SPC',game:'Zoo Keeper',score:1000,medal:'gold',date:'2026-12-29T12:00:00Z'},{id:457,player:'DON',game:'Gauntlet',score:1200,medal:'silver',date:'2026-12-28T12:00:00Z'}]}:path==='arcade-records.json'?{records:[]}:{schema_version:1,awards:[{id:'daily_champion:DON:2026-12-28',type:'daily_champion',player:'DON',name:'Daily Champion',game:'Gauntlet',date:'2026-12-28'},{id:'daily_champion:SPC:2026-12-29',type:'daily_champion',player:'SPC',name:'Daily Champion',game:'Zoo Keeper',date:'2026-12-29'}]}});
    window.turnstile={render:(el,options)=>{options.callback('mock-turnstile');return 1},remove:()=>{},reset:()=>{}};
    window.fetch=async (path,opts={})=>{
      path=String(path);
      if(opts.method==='POST'&&path.includes('/functions/v1/social-arcade')){window.testWrites.push({path,body:JSON.parse(opts.body)});return {ok:true,json:async()=>({success:true,comment_id:99})};}
      if(path.includes('/social-arcade?'))return {ok:true,json:async()=>window.emptyMedal?{reactions:{},comments:[]}:{reactions:{heart:2},comments:[{id:1,player_initials:'DON',message:'Nice score!'}]}};
      if(path.includes('/social-arcade-community'))return {ok:true,json:async()=>({comments:[{id:3,player_initials:'SPC',message:'Hello arcade!',created_at:'2026-12-29T12:00:00Z'}]})};
      return {ok:true,json:async()=>[]};
    };
    """
    page=browser.new_page(viewport={'width':390,'height':844})
    page.on('pageerror',lambda error: print('HUB BROWSER ERROR:',error))
    try:
        page.goto(url.rsplit('/',1)[0]+'/')
        page.evaluate("localStorage.setItem('legends-activity-scope-v1','mine')")
        medal_styles='\n'.join(line for line in html.splitlines() if line.startswith('#legends-community-activity .medal-card'))
        page.set_content('<style>[hidden]{display:none!important}.arcade-social-overlay,.arcade-community-dialog{position:fixed;inset:0;background:#fff;z-index:1000;overflow:auto}'+medal_styles+'</style><link rel="stylesheet" href="/epic-moments.css"><details id="legends-hub-entry" open><summary>Legends Hub</summary>'+markup+'</details><script>'+mock+'</script><script>'+social+'</script><script>'+unified+'</script>')
        assert page.locator('[data-activity-scope="everyone"]').get_attribute('aria-pressed')=='true'
        assert not page.locator('#legends-feed-tab').is_visible()
        assert not page.locator('#legends-inbox-tab').is_visible()
        assert page.locator('#legends-hub-inbox-panel').is_visible()
        assert not page.locator('#arcade-community').is_visible()
        assert page.locator('#arcade-moments-open').is_visible()
        for selector in ['#arcade-community-toggle','#arcade-moments-open']:
            button=page.locator(selector)
            assert button.evaluate("(el)=>(getComputedStyle(el).boxShadow.match(/rgba?/g)||[]).length")>=4
            assert button.locator('span').evaluate("(el)=>getComputedStyle(el).filter.includes('drop-shadow')")
        hub=page.locator('#legends-hub-entry')
        hub.locator('summary').click()
        page.locator('#legends-hub-inbox-panel').wait_for(state='hidden')
        hub.locator('summary').click()
        page.locator('[data-activity-scope="mine"]').click()
        page.locator('[data-inbox-filter="achievements"]').click()
        assert page.locator('[data-inbox-filter="achievements"]').get_attribute('aria-pressed')=='true'
        hub.locator('summary').click()
        page.locator('#legends-hub-inbox-panel').wait_for(state='hidden')
        hub.locator('summary').click()
        assert page.locator('[data-activity-scope="everyone"]').get_attribute('aria-pressed')=='true'
        assert page.locator('[data-inbox-filter="all"]').get_attribute('aria-pressed')=='true'
        # A notification may explicitly open a specific destination before the native toggle event.
        hub.locator('summary').click()
        page.locator('#legends-hub-inbox-panel').wait_for(state='hidden')
        page.wait_for_timeout(100)
        page.evaluate("""()=>{document.getElementById('legends-hub-entry').open=true;document.querySelector('[data-inbox-filter="medals"]').click()}""")
        page.wait_for_timeout(100)
        assert page.locator('[data-inbox-filter="medals"]').get_attribute('aria-pressed')=='true'
        page.locator('[data-inbox-filter="medals"]').click()
        assert not page.locator('#arcade-community').is_visible()
        medal=page.locator('[data-notification-score="456"]')
        medal.wait_for()
        medal.locator('.arcade-trash-message').filter(has_text='Nice score!').wait_for()
        row=medal.locator('.arcade-medal-actions')
        assert row.locator('button').count()==2
        assert row.locator('.mom-props').is_visible() and row.locator('.mom-say').is_visible()
        for width in [390,320]:
            page.set_viewport_size({'width':width,'height':844})
            a=row.locator('.mom-props').bounding_box()
            b=row.locator('.mom-say').bounding_box()
            assert abs(a['y']-b['y'])<1 and a['x']+a['width']<=b['x']+1
        page.set_viewport_size({'width':390,'height':844})
        assert medal.locator('.arcade-trash-title').is_hidden()
        page.evaluate("window.emptyMedal=true;arcadeRefreshReactionTotals(456)")
        medal.locator('.arcade-trash').wait_for(state='hidden')
        assert medal.locator('.arcade-reaction-entry').is_hidden()
        assert row.is_visible()
        page.evaluate("window.emptyMedal=false;arcadeRefreshReactionTotals(456)")
        medal.locator('.arcade-trash-message').filter(has_text='Nice score!').wait_for()
        medal.locator('.arcade-reaction-trigger').click()
        assert page.locator('#arcade-social-overlay').is_visible()
        assert page.locator('#arcade-social-choices button').count()==8
        page.locator('#arcade-social-initials').fill('DON')
        page.locator('#arcade-social-save').click()
        try:
            page.wait_for_function('window.testWrites.length===1',timeout=5000)
        except Exception as e:
            raise AssertionError(page.locator('#arcade-social-status').text_content()+' • writes='+str(page.evaluate('window.testWrites'))+' • url='+page.url) from e
        assert page.evaluate('window.testWrites[0].body.score_id')==456
        page.locator('#arcade-social-overlay').wait_for(state='hidden')
        medal.locator('.arcade-trash-add').click()
        page.locator('#arcade-trash-initials').fill('DON')
        page.locator('#arcade-trash-message').fill('Great game!')
        page.locator('#arcade-trash-submit').click()
        page.wait_for_function('window.testWrites.length===2',timeout=5000)
        assert page.evaluate('window.testWrites[1].body.score_id')==456
        page.locator('#arcade-trash-overlay').wait_for(state='hidden')
        page.locator('#arcade-community-toggle').click()
        assert page.locator('#arcade-community').is_visible()
        page.locator('#arcade-community-compose').click()
        page.locator('.arcade-community-dialog input').fill('DON')
        page.locator('.arcade-community-dialog textarea').fill('Test community')
        page.locator('.arcade-community-dialog button').filter(has_text='POST MESSAGE').click()
        page.wait_for_function('window.testWrites.length===3',timeout=5000)
        assert page.evaluate('window.testWrites[2].path.endsWith("/social-arcade-community-write")')
        page.locator('[data-activity-scope="mine"]').click()
        assert not page.locator('#arcade-community').is_visible()
        page.locator('[data-activity-scope="everyone"]').click()
        page.locator('[data-inbox-filter="medals"]').click()
        page.evaluate("window.arcadePendingMedal='456';window.dispatchEvent(new Event('arcade-medal-link'))")
        assert medal.get_attribute('data-notification-highlight')=='true'
        assert page.evaluate('window.arcadePendingMedal') is None
        # Everyone contains incoming, outgoing, third-party and original posts.
        page.evaluate("""()=>{
          const d='2026-12-30T12:00:00Z';
          window.arcadeHubSocialItems=[
            {id:'incoming',kind:'props',target:'score:457',actor:'SPC',reaction:'poop',date:d},
            {id:'outgoing',kind:'comment',target:'score:456',actor:'DON',recipient:'SPC',message:'Great game',date:d},
            {id:'thirdparty',kind:'props',target:'award:example:SPC',actor:'VJG',recipient:'SPC',reaction:'heart',date:d},
            {id:'mine-post',kind:'community',target:'community:1',actor:'DON',message:'Hello all',date:d},
            {id:'other-post',kind:'community',target:'community:2',actor:'SPC',message:'Hi everyone',date:d},
            {id:'moment',kind:'moment',target:'moment:00000000-0000-4000-8000-000000000001',actor:'VJG',title:'Memories',date:d},
            {id:'incoming-comment',kind:'comment',target:'moment_photo:00000000-0000-4000-8000-000000000002:0',actor:'VJG',recipient:'DON',message:'Nice photo!',date:d}
          ];window.arcadeHubSocialState={ready:true,more:false,error:false};
          window.dispatchEvent(new CustomEvent('arcade-player-pass-activated',{detail:{source:'verified_session_restore',player:'DON'}}));
        }""")
        page.locator('[data-inbox-filter="social"]').click()
        list=page.locator('#legends-community-activity')
        assert list.locator('[data-social-activity-id]').count()==7
        assert 'SPC → DON' in list.locator('[data-social-activity-id="incoming"]').inner_text()
        assert 'DON → SPC' in list.locator('[data-social-activity-id="outgoing"]').inner_text()
        page.locator('[data-activity-scope="mine"]').click()
        assert sorted(list.locator('[data-social-activity-id]').evaluate_all("(nodes)=>nodes.map(n=>n.dataset.socialActivityId)"))==['incoming','incoming-comment','mine-post']
        page.locator('[data-inbox-filter="medals"]').click()
        assert list.locator('[data-notification-score="457"]').count()==1
        assert list.locator('[data-notification-score="456"]').count()==0
        page.locator('[data-inbox-filter="achievements"]').click()
        assert list.get_by_text('DON • Gauntlet',exact=False).count()==1
        assert list.get_by_text('SPC • Zoo Keeper',exact=False).count()==0
        page.locator('[data-activity-scope="everyone"]').click()
        assert list.get_by_text('SPC • Zoo Keeper',exact=False).count()==1
        page.locator('[data-inbox-filter="social"]').click()
        assert list.locator('[data-social-activity-id]').count()==7
        page.evaluate("window.dispatchEvent(new Event('arcade-player-pass-verification-failed'))")
        assert list.locator('[data-social-activity-id]').count()==0
        print('PASS: single Hub, existing social dialogs, Everyone default, full social timeline, personal incoming-only filtering, medals/trophies and privacy')
    finally:
        page.close()


def test_private_moments(browser,url):
    """Exercise the real Moments module against a fake verified Player Pass and media service."""
    page=browser.new_page(viewport={'width':390,'height':844})
    try:
        page.goto(url.rsplit('/',1)[0]+'/')
        page.set_content('<link rel="stylesheet" href="/epic-moments.css"><button id="arcade-moments-open">Moments</button>')
        page.evaluate("""async()=>{
          window.allowed=false;window.saved=[];window.uploads=[];window.downloads=[];window.styleWrites=[];window.mediaBlobs={};window.threads={};window.reactorReads=[];window.reactionWrites=0;window.removals=[];window.failNextReply=false;
          const getThread=k=>window.threads[k]??={comments:[],mine:null,reactions:{}};
          const rpc=async (_,args)=>{
            const a=args.p_action,p=args.p_payload;
            if(!window.allowed)return {error:{code:'42501'}};
            if(_==='arcade_moment_reaction_details'){window.reactorReads.push(args.p_target);const t=getThread(args.p_target);return {data:{ok:true,reactors:t.roster|| (t.mine?[{player:'DON',reaction:t.mine}]:[])}};}
            if(a==='status')return {data:{ok:true,player:'DON'}};
            if(a==='header')return {data:{ok:true,image:'UklGRgAAAAA='}};
            if(a==='alerts')return {data:{ok:true,items:[]}};
            if(a==='list'){window.lastList={...p};return {data:{ok:true,items:window.saved.filter(x=>!p.id||x.id===p.id).slice(p.offset,p.offset+25).map(x=>({...x,discussion:getThread('moment:'+x.id),photo_discussions:x.photos.map((_,i)=>getThread('moment_photo:'+x.id+':'+i))}))}};}
            if(a==='post'){window.saved.push({...p,player:'DON',created_at:new Date().toISOString(),can_edit:true,pixelated_indices:p.pixelate_all?p.photos.map((_,i)=>i):[]});return {data:{ok:true,id:p.id}};}
            if(a==='edit'){Object.assign(window.saved.find(x=>x.id===p.id),p);return {data:{ok:true}};}
            if(a==='delete'){window.saved=window.saved.filter(x=>x.id!==p.id);return {data:{ok:true,photos:[]}};}
            if(a==='set_photo_style'){let row=window.saved.find(x=>x.id===p.id);if(!row.can_edit)return {error:{code:'42501'}};window.styleWrites.push(p);row.pixelated_indices=row.pixelated_indices.filter(i=>i!==p.photo_index);if(p.pixelated)row.pixelated_indices.push(p.photo_index);return {data:{ok:true,pixelated:p.pixelated}};}
            const thread=getThread(p.target);
            if(a==='comment'){
              if(!thread.comments.some(c=>c.id===p.id))thread.comments.push({id:p.id,player:'DON',message:p.message||'📷 Photo reply',photo_path:p.photo_path||null,date:new Date().toISOString(),can_delete:true});
              if(p.photo_path&&window.failNextReply){window.failNextReply=false;return {error:{code:'network'}};}
            }
            if(a==='delete_comment'){
              const c=thread.comments.find(c=>c.id===p.id);thread.comments=thread.comments.filter(c=>c.id!==p.id);
              return {data:{ok:true,...thread,removed_photo:c?.photo_path||null}};
            }
            if(a==='react'){window.reactionWrites++;thread.mine=p.reaction;thread.reactions={[p.reaction]:1};}
            return {data:{ok:true,...thread}};
          };
          const supabase={rpc,functions:{invoke:async(name)=>({data:{ok:true,items:window.saved.map(x=>({id:x.id,kind:'moment',target:'moment:'+x.id,actor:x.player,date:x.created_at,title:x.title})),more:false}})},auth:{onAuthStateChange:fn=>{window.authChange=fn},getUser:async()=>({data:{user:{id:'00000000-0000-4000-8000-000000000001'}}})},
            storage:{from:()=>({upload:async(path,blob)=>{window.uploads.push({path,type:blob.type,size:blob.size});window.mediaBlobs[path]=blob;return {}},download:async(path)=>{window.downloads.push(path);return {data:window.mediaBlobs[path]}},remove:async(paths)=>{window.removals.push(...paths);for(const p of paths)delete window.mediaBlobs[p];return {}}})}};
          const {mountArcadeMoments,pixelateMomentPhoto}=await import('/epic-moments.js');mountArcadeMoments({supabase});
          // The real rendering function preserves aspect ratio, retains
          // group-photo detail, and maps to a limited artist-designed palette.
          const src=document.createElement('canvas');src.width=1024;src.height=768;
          const c=src.getContext('2d');const gradient=c.createLinearGradient(0,0,1024,768);
          gradient.addColorStop(0,'#8e4e3a');gradient.addColorStop(1,'#2a8dca');
          c.fillStyle=gradient;c.fillRect(0,0,1024,768);c.fillStyle='#e8ab7f';c.fillRect(200,200,350,290);c.fillStyle='#15111e';c.fillRect(240,260,30,30);
          const raw=src.toDataURL();const art=pixelateMomentPhoto(src);
          const again=pixelateMomentPhoto(src);const colors=new Set();const pixels=art.getContext('2d').getImageData(0,0,art.width,art.height).data;
          for(let i=0;i<pixels.length;i+=4)colors.add(pixels.slice(i,i+3).join(','));
          window.artProof={width:art.width,height:art.height,colors:colors.size,original:src.toDataURL()===raw,deterministic:art.toDataURL()===again.toDataURL()};
        }""")
        proof=page.evaluate('window.artProof')
        assert proof['width']==256 and proof['height']==192 and 3<proof['colors']<=90
        assert proof['original'] and proof['deterministic']
        page.locator('#arcade-moments-open').click()
        page.get_by_text('An active Player Pass is required.',exact=False).wait_for()
        assert not page.locator('#moments-composer').is_visible()
        page.locator('#epic-moments-page .mom-close').click()
        page.evaluate('window.allowed=true')
        page.locator('#arcade-moments-open').click()
        post_toggle=page.locator('.mom-compose-toggle')
        archive_toggle=page.locator('.mom-archive-toggle')
        view_all=page.locator('.mom-view-all')
        composer=page.locator('#moments-composer')
        filters=page.locator('#moments-archive-filters')
        post_toggle.wait_for()
        assert composer.is_hidden() and filters.is_hidden()
        assert post_toggle.get_attribute('aria-expanded')=='false'
        assert archive_toggle.get_attribute('aria-expanded')=='false'
        assert archive_toggle.get_attribute('aria-controls')=='moments-archive-filters'
        for width in [390,320]:
            page.set_viewport_size({'width':width,'height':844})
            a,b=archive_toggle.bounding_box(),view_all.bounding_box()
            panel=page.locator('.mom-page').bounding_box()
            assert abs(a['y']-b['y'])<1 and a['x']+a['width']<=b['x']+1
            assert a['x']>=panel['x'] and b['x']+b['width']<=panel['x']+panel['width']+1
        page.set_viewport_size({'width':390,'height':844})
        archive_toggle.click()
        filters.wait_for()
        assert archive_toggle.get_attribute('aria-expanded')=='true'
        filters.locator('[name="search"]').fill('cabinet')
        filters.locator('[name="year"]').select_option('2020')
        filters.get_by_role('button',name='SEARCH',exact=True).click()
        page.wait_for_function("window.lastList?.search==='cabinet' && window.lastList?.year==='2020'")
        view_all.click()
        assert filters.is_hidden()
        page.wait_for_function("window.lastList?.year==='' && window.lastList?.search==='' && !window.lastList?.id")
        archive_toggle.click()
        assert filters.locator('[name="search"]').input_value()==''
        assert filters.locator('[name="year"]').input_value()==''
        archive_toggle.click()
        post_toggle.click()
        composer.wait_for()
        assert post_toggle.get_attribute('aria-expanded')=='true'
        composer.locator('[name="story"]').fill('Keep my draft')
        post_toggle.click()
        assert composer.is_hidden()
        post_toggle.click()
        assert composer.locator('[name="story"]').input_value()=='Keep my draft'
        for width in [390,320]:
            page.set_viewport_size({'width':width,'height':844})
            form=page.locator('#moments-composer').bounding_box()
            date_field=page.locator('#moments-composer input[type="date"]').bounding_box()
            assert date_field['x']>=form['x'] and date_field['x']+date_field['width']<=form['x']+form['width']+1
        page.set_viewport_size({'width':390,'height':844})
        page.locator('#moments-composer input[name="title"]').fill('A hilarious night')
        page.locator('#moments-composer textarea').fill('A lasting memory')
        page.locator('#moments-composer input[name="event_day"]').fill('2020-01-02')
        png=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAE0lEQVR4nGP8v5QBD2DCJzlypQEHvwG4NkZwQQAAAABJRU5ErkJggg==')
        page.locator('#moments-composer input[type="file"]').set_input_files({'name':'photo.png','mimeType':'image/png','buffer':png})
        page.locator('#moments-composer input[name="pixelate_all"]').check()
        page.locator('#moments-composer button[type="submit"]').click()
        page.locator('.mom-post').get_by_text('A hilarious night').wait_for()
        assert composer.is_hidden() and post_toggle.get_attribute('aria-expanded')=='false'
        assert page.evaluate('window.saved[0].event_day')=='2020-01-02'
        assert page.evaluate('window.uploads.length===1 && window.uploads[0].type==="image/jpeg" && window.uploads[0].size<2097152')
        try:
            page.locator('.mom-photo-visual canvas').wait_for(timeout=10000)
        except Exception as e:
            raise AssertionError('Photo state: '+page.locator('.mom-photo-wrap').inner_text()+' • saved style='+str(page.evaluate('window.saved[0].pixelated_indices'))+' • image='+str(page.locator('.mom-photo-visual').inner_html())) from e
        assert page.locator('.mom-photo-visual img').is_hidden()
        for width in [390,320]:
            page.set_viewport_size({'width':width,'height':844})
            for region in ['.mom-post-discussion','.mom-photo-wrap']:
                actions=page.locator(region+' .mom-thread-actions')
                a=actions.locator('.mom-props').bounding_box()
                b=actions.locator('.mom-say').bounding_box()
                assert abs(a['y']-b['y'])<1 and a['x']+a['width']<=b['x']+1
        page.set_viewport_size({'width':390,'height':844})
        assert page.locator('.mom-banner').evaluate("(el)=>getComputedStyle(el).paddingTop")=='5px'
        assert page.locator('.mom-banner').evaluate("(el)=>getComputedStyle(el).borderTopWidth")=='4px'
        assert page.locator('.mom-banner').evaluate("(el)=>(getComputedStyle(el).boxShadow.match(/rgba?/g)||[]).length")>=5
        assert page.locator('.mom-page').evaluate("(el)=>getComputedStyle(el).borderTopWidth")=='3px'
        # A full-viewport viewer fits original and arcade art without cropping,
        # keeps controls visible, and gives the picture the remaining screen.
        def assert_full_photo_viewer():
            viewer=page.locator('.mom-viewer')
            visual=viewer.locator('.mom-viewer-visual')
            image=visual.locator('img,canvas')
            for width,height in [(320,568),(390,844),(844,390),(1024,600),(1440,900)]:
                page.set_viewport_size({'width':width,'height':height})
                box=viewer.bounding_box();photo=visual.bounding_box()
                assert abs(box['x'])<=1 and abs(box['y'])<=1 and abs(box['width']-width)<=1 and abs(box['height']-height)<=1,(width,height,box)
                assert photo['height']>=height-110 and photo['width']>=width-24,(width,height,photo)
                assert image.evaluate("(node)=>getComputedStyle(node).objectFit")=='contain'
                for control in viewer.locator('.mom-viewer-toolbar button').all():
                    b=control.bounding_box()
                    assert b['x']>=0 and b['y']>=0 and b['x']+b['width']<=width+1 and b['y']+b['height']<=height+1
            page.set_viewport_size({'width':390,'height':844})
        # Viewer preference is local, not the author's default or a storage write.
        original_url=page.locator('.mom-photo-visual img').get_attribute('src')
        page.locator('.mom-photo-wrap .mom-view-toggle').click()
        page.locator('.mom-photo-visual img').wait_for()
        assert page.locator('.mom-photo-visual canvas').is_hidden()
        assert page.evaluate('window.saved[0].pixelated_indices[0]')==0
        assert page.evaluate('window.styleWrites.length')==0
        page.locator('.mom-photo-visual img').click()
        page.locator('.mom-viewer img').wait_for()
        assert_full_photo_viewer()
        page.locator('.mom-viewer .mom-view-toggle').click()
        page.locator('.mom-viewer canvas').wait_for()
        assert_full_photo_viewer()
        assert page.evaluate('window.styleWrites.length')==0
        page.locator('.mom-viewer .mom-view-toggle').click()
        page.locator('.mom-viewer img').wait_for()
        assert page.locator('.mom-viewer img').get_attribute('src')==original_url
        page.locator('.mom-viewer .mom-close').click()
        assert page.locator('.mom-photo-visual img').is_visible()
        assert page.evaluate('window.downloads.length')==1
        # Only the author's explicit default controls persist style.
        page.locator('.mom-style-toggle').click()
        page.wait_for_function('window.saved[0].pixelated_indices.length===0')
        assert page.locator('.mom-photo-visual img').is_visible()
        page.locator('.mom-style-toggle').click()
        page.locator('.mom-photo-visual canvas').wait_for()
        assert page.evaluate('window.saved[0].pixelated_indices[0]')==0
        assert page.evaluate('window.styleWrites.length')==2
        assert page.evaluate('window.uploads.length')==1
        page.locator('.mom-post-discussion .mom-say').click()
        page.locator('.mom-thread textarea').fill('Great memory!')
        page.locator('.mom-thread .mom-primary').click()
        page.locator('.mom-comments').get_by_text('Great memory!').wait_for()
        page.locator('.mom-choice-grid button').filter(has_text='Puke').click()
        page.wait_for_function("Object.values(window.threads).some(t=>t.mine==='puke')")
        page.locator('.mom-thread .mom-close').click()
        page.locator('.mom-post-discussion .mom-thread-preview').get_by_text('Great memory!').wait_for()
        # The actual reaction chip is a read-only shortcut, not a reaction action.
        page.locator('.mom-post-discussion .mom-reaction-chip').filter(has_text='🤮 1').click()
        page.locator('.mom-reactor-row').get_by_text('DON',exact=True).wait_for()
        assert page.locator('.mom-reactor-row').get_by_text('Puke',exact=False).is_visible()
        assert page.evaluate('window.reactionWrites')==1
        page.locator('.mom-reactors-dialog .mom-close').click()
        page.locator('.mom-photo-wrap .mom-say').click()
        page.locator('.mom-thread textarea').fill('Funny photo!')
        page.locator('.mom-thread .mom-primary').click()
        page.locator('.mom-comments').get_by_text('Funny photo!').wait_for()
        assert page.locator('.mom-comments').get_by_text('Great memory!').count()==0
        page.locator('.mom-choice-grid button').filter(has_text='LOL').click()
        page.wait_for_function("Object.values(window.threads).some(t=>t.mine==='laugh')")
        page.locator('.mom-thread .mom-close').click()
        page.locator('.mom-photo-wrap .mom-thread-preview').get_by_text('Funny photo!').wait_for()
        page.locator('.mom-post').get_by_role('button',name='EDIT',exact=True).click()
        assert composer.is_visible() and post_toggle.get_attribute('aria-expanded')=='true'
        page.locator('#moments-composer input[name="title"]').fill('Edited title')
        page.locator('#moments-composer button[type="submit"]').click()
        page.locator('.mom-post').get_by_text('Edited title').wait_for()
        assert composer.is_hidden()
        assert page.evaluate('window.saved.length')==1
        page.locator('.mom-photo-visual canvas').wait_for()
        assert page.evaluate('window.uploads.length')==1
        # A non-editor sees the posted default and can flip either mode
        # in both the card and full-screen viewer without any backend writes.
        page.locator('#epic-moments-page .mom-close').click()
        page.evaluate('window.saved[0].can_edit=false')
        page.locator('#arcade-moments-open').click()
        page.locator('.mom-photo-visual canvas').wait_for()
        assert composer.is_hidden() and filters.is_hidden()
        assert page.locator('.mom-style-toggle').is_hidden()
        assert page.locator('.mom-photo-wrap .mom-view-toggle').is_visible()
        page.locator('.mom-photo-wrap .mom-view-toggle').click()
        page.locator('.mom-photo-visual img').wait_for()
        assert page.locator('.mom-photo-visual canvas').is_hidden()
        page.locator('.mom-photo-visual img').click()
        page.locator('.mom-viewer .mom-view-toggle').click()
        page.locator('.mom-viewer canvas').wait_for()
        page.locator('.mom-viewer .mom-close').click()
        assert page.evaluate('window.styleWrites.length')==2
        assert page.evaluate('window.saved[0].pixelated_indices[0]')==0
        assert page.evaluate('window.uploads.length')==1
        # Reopening gets the saved default, not someone else's local view.
        page.locator('#epic-moments-page .mom-close').click()
        page.evaluate('window.saved[0].pixelated_indices=[]')
        page.locator('#arcade-moments-open').click()
        page.locator('.mom-photo-visual img').wait_for()
        assert page.locator('.mom-style-toggle').is_hidden()
        page.locator('.mom-photo-wrap .mom-view-toggle').click()
        page.locator('.mom-photo-visual canvas').wait_for()
        assert page.evaluate('window.saved[0].pixelated_indices.length')==0
        assert page.evaluate('window.styleWrites.length')==2
        # Existing reactions by multiple players display on reload; the photo
        # and whole post retain independent counts and the selected emoji filters.
        page.locator('#epic-moments-page .mom-close').click()
        page.evaluate("""()=>{const id=window.saved[0].id;
          Object.assign(window.threads['moment:'+id],{reactions:{heart:2,laugh:1},roster:[{player:'DON',reaction:'heart'},{player:'SPC',reaction:'heart'},{player:'VJG',reaction:'laugh'}]});
          Object.assign(window.threads['moment_photo:'+id+':0'],{reactions:{puke:1},roster:[{player:'GPS',reaction:'puke'}]});
        }""")
        page.locator('#arcade-moments-open').click()
        page.locator('.mom-post-discussion .mom-reaction-chip').filter(has_text='❤️ 2').wait_for()
        page.locator('.mom-photo-wrap .mom-reaction-chip').filter(has_text='🤮 1').wait_for()
        page.locator('.mom-post-discussion .mom-reaction-chip').filter(has_text='❤️ 2').click()
        page.locator('.mom-reactor-row').get_by_text('SPC',exact=True).wait_for()
        assert page.locator('.mom-reactor-row').count()==2
        assert page.locator('.mom-reactor-row').get_by_text('VJG',exact=True).count()==0
        page.locator('.mom-reactors-tabs').get_by_role('button',name='All 3 reactions').click()
        assert page.locator('.mom-reactor-row').count()==3
        assert page.locator('.mom-reactor-row').get_by_text('VJG',exact=True).is_visible()
        page.locator('.mom-reactors-tabs').get_by_role('button',name='LOL: 1').click()
        assert page.locator('.mom-reactor-row').count()==1
        assert page.locator('.mom-reactor-row').get_by_text('VJG',exact=True).is_visible()
        page.locator('.mom-reactors-dialog .mom-close').click()
        page.locator('.mom-photo-wrap .mom-reaction-chip').filter(has_text='🤮 1').click()
        page.locator('.mom-reactor-row').get_by_text('GPS',exact=True).wait_for()
        assert page.locator('.mom-reactor-row').count()==1
        assert page.evaluate('window.reactionWrites')==2
        assert page.evaluate("window.reactorReads.at(-1).startsWith('moment_photo:')")
        page.locator('.mom-reactors-dialog .mom-close').click()
        # Picture-only response, with an ambiguous committed RPC response.
        page.locator('.mom-post-discussion .mom-say').click()
        file_input=page.locator('.mom-thread input[name="reply_photo"]')
        file_input.wait_for()
        assert not page.locator('.mom-thread textarea').evaluate('(n)=>n.required')
        file_input.set_input_files({'name':'response.png','mimeType':'image/png','buffer':png})
        assert page.locator('.mom-reply-draft').is_visible()
        page.evaluate('window.failNextReply=true')
        page.locator('.mom-thread .mom-primary').click()
        page.locator('.mom-reply-image-button img').wait_for()
        assert page.evaluate("window.uploads.length===2 && window.uploads[1].path.includes('/replies/') && window.uploads[1].type==='image/jpeg'")
        assert page.evaluate("Object.values(window.threads).flatMap(t=>t.comments).filter(c=>c.photo_path).length===1")
        assert page.locator('.mom-reply-draft').is_hidden()
        page.locator('.mom-reply-image-button').click()
        page.locator('.mom-viewer img').wait_for()
        assert_full_photo_viewer()
        page.locator('.mom-viewer .mom-view-toggle').click()
        page.locator('.mom-viewer canvas').wait_for()
        assert_full_photo_viewer()
        page.locator('.mom-viewer .mom-view-toggle').click()
        page.locator('.mom-viewer img').wait_for()
        page.locator('.mom-viewer .mom-close').click()
        page.locator('.mom-thread .mom-close').click()
        page.locator('.mom-post-discussion .mom-preview-photo').wait_for()
        page.locator('.mom-post-discussion .mom-preview-photo').click()
        page.locator('.mom-reply-image-button img').wait_for()
        # Author deletion requests cleanup of the exact attached object.
        page.once('dialog',lambda d:d.accept())
        page.locator('.mom-comment').filter(has=page.locator('.mom-reply-image-button')).get_by_role('button',name='DELETE COMMENT').click()
        page.wait_for_function("window.removals.some(x=>x.includes('/replies/'))")
        assert page.locator('.mom-reply-image-button').count()==0
        page.locator('.mom-thread .mom-close').click()
        # Individual-photo conversations also support captioned image replies.
        page.locator('.mom-photo-wrap .mom-say').click()
        page.locator('.mom-thread textarea').fill('Here is another angle!')
        file_input.set_input_files({'name':'angle.png','mimeType':'image/png','buffer':png})
        page.locator('.mom-thread .mom-primary').click()
        page.locator('.mom-reply-image-button img').wait_for()
        page.locator('.mom-comments').get_by_text('Here is another angle!').wait_for()
        page.locator('.mom-thread .mom-close').click()
        page.evaluate("window.arcadeOpenActivityThread('news:fixture','News')")
        page.locator('.mom-thread textarea').wait_for()
        assert file_input.is_hidden() and page.locator('.mom-thread textarea').evaluate('(n)=>n.required')
        page.locator('.mom-thread .mom-close').click()
        page.locator('.mom-photo-wrap .mom-say').click()
        page.locator('.mom-reply-image-button img').wait_for()
        # Auth invalidation clears media and the draft, not just the parent gallery.
        page.evaluate("window.allowed=false;window.authChange('SIGNED_OUT')")
        assert not page.locator('.mom-thread').is_visible()
        assert page.locator('.mom-reply-image-button img').count()==0
        assert not page.locator('.mom-reactors-dialog').is_visible()
        assert not page.locator('.mom-reactors-dialog').is_visible()
        assert page.locator('.mom-reactor-row').count()==0
        assert not page.locator('#epic-moments-page').is_visible()
        assert page.locator('.mom-post').count()==0
        print('PASS: tappable reaction counts, read-only player roster, emoji filtering, independent per-photo reactions, signout clears roster, compact disclosure defaults, mobile archive controls, draft preservation, filter reset, automatic edit expansion, verified private Moments, preserved original, illustrated palette, private viewer-only alternate view, authorized saved default, independent photo/post threads and emoji palette, editing, signout clears private content')
    finally:
        page.close()



def test_private_moments_attract(browser,url):
    page=browser.new_page(viewport={'width':390,'height':844})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    try:
        page.clock.install(time=NOW)
        page.clock.pause_at(NOW+timedelta(seconds=1))
        page.goto(url)
        page.evaluate("""async()=>{
          window.fixtureBadges=[];window.momentReads=[];window.momentDownloads=[];window.momentWrites=0;window.__arcadeVerifiedPlayerPass=null;
          const id=n=>'00000000-0000-4000-8000-00000000000'+n;
          const content=[
            {id:id(1),player:'DON',title:'An epic retro memory',story:'A hilarious moment in the Man Cave.',event_day:'2021-03-04',photos:['private/one.jpg'],pixelated_indices:[0]},
            {id:id(2),player:'SPC',title:'A story without a photo',story:'The funniest cabinet repair of all time.',event_day:'2020-01-02',photos:[],pixelated_indices:[]},
            {id:id(3),player:'VJG',title:'A photo in original mode',story:'A great night at the arcade.',event_day:'2019-06-07',photos:['private/three.jpg'],pixelated_indices:[]}
          ];
          const canvas=document.createElement('canvas');canvas.width=300;canvas.height=200;const ctx=canvas.getContext('2d');ctx.fillStyle='#3a6f9f';ctx.fillRect(0,0,300,200);ctx.fillStyle='#face80';ctx.fillRect(60,45,160,120);const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg'));
          const supabase={rpc:async(name,args)=>{
            if(name!=='arcade_moments_action'||args.p_action!=='list'){window.momentWrites++;throw Error('unexpected write')}
            momentReads.push(args.p_payload.offset);
            if(window.delayArchive)await new Promise(r=>window.releaseArchive=r);
            if(!window.__arcadeVerifiedPlayerPass)return {error:{code:'42501'}};
            return {data:{ok:true,player:'DON',items:content.slice(args.p_payload.offset)}};
          },storage:{from:()=>({download:async(path)=>{momentDownloads.push(path);return {data:blob}}})},auth:{onAuthStateChange:fn=>{window.momentAuth=fn}}};
          const {mountMomentsAttract}=await import('/epic-moments.js');mountMomentsAttract({supabase});
        }""")
        durations={'trivia-yesterday':24000,'fun-fact':15000,'wanted':10000,'scumbag':10000,'hero':10000,'moments':20000,'guy-night':14000,'season-hunters':14000,'weekly-trivia':14000,'duel-results':16000,'neon-highway':12000,'cabinet-parade':12000,'pinball-frenzy':12000}
        def until(expected):
            for _ in range(40):
                if stage(page)==expected:return
                go(page,durations.get(stage(page),8500))
            raise AssertionError('Never reached '+expected+'; current '+str(stage(page)))
        go(page,60000)
        until('duel')
        page.wait_for_timeout(100)
        go(page,8500)
        assert stage(page)=='hunters' and page.evaluate('momentReads.length')==0
        assert page.locator('.attract-moment-media').is_hidden()
        page.keyboard.press('Escape')
        page.evaluate("window.__arcadeVerifiedPlayerPass={player:'DON'}")
        go(page,60000)
        until('duel')
        page.wait_for_timeout(350)
        go(page,8500)
        assert stage(page)=='moments'
        assert page.locator('.attract-moment-title').inner_text()=='An epic retro memory'
        assert 'DON' in page.locator('.attract-moment-meta').inner_text() and '2021' in page.locator('.attract-moment-meta').inner_text()
        assert page.locator('.attract-moment-media canvas').is_visible()
        assert page.locator('.attract-moment-media img').count()==0
        for width,height in [(320,568),(390,844),(1024,600),(844,390)]:
            page.set_viewport_size({'width':width,'height':height})
            dimensions(page,'.attract-moment-body')
            assert page.locator('.attract-moment-media canvas').is_visible()
        page.set_viewport_size({'width':390,'height':844})
        go(page,19999)
        assert stage(page)=='moments'
        go(page,1)
        assert stage(page)=='hunters'
        assert page.locator('.attract-moment-title').text_content()=='' and page.locator('.attract-moment-media canvas').count()==0
        until('duel')
        page.wait_for_timeout(200)
        go(page,8500)
        assert stage(page)=='moments'
        assert page.locator('.attract-moment-title').inner_text()=='A story without a photo'
        assert page.locator('.attract-moment-media').is_hidden()
        go(page,20000)
        until('duel')
        page.wait_for_timeout(350)
        go(page,8500)
        assert stage(page)=='moments'
        assert page.locator('.attract-moment-media img').is_visible()
        assert page.locator('.attract-moment-media img').get_attribute('src').startswith('blob:')
        assert page.evaluate('momentReads')==[0,1,2]
        assert page.evaluate('momentDownloads')==['private/one.jpg','private/three.jpg']
        # Immediate privacy clear, including the displayed original Blob URL.
        page.evaluate("window.__arcadeVerifiedPlayerPass=null;window.momentAuth('SIGNED_OUT')")
        assert stage(page)!='moments' and page.locator('.attract-moment-media img').count()==0
        assert page.locator('.attract-moment-title').text_content()=='' and page.locator('.attract-moment-story').text_content()==''
        page.keyboard.press('Escape')
        assert page.locator('#arcade-attract').is_hidden()
        page.evaluate("window.__arcadeVerifiedPlayerPass={player:'DON'};window.delayArchive=true")
        go(page,60000)
        until('duel')
        page.wait_for_function('typeof window.releaseArchive==="function"')
        page.keyboard.press('Escape')
        page.evaluate('window.releaseArchive()')
        page.wait_for_timeout(200)
        assert page.locator('#arcade-attract').is_hidden() and page.locator('.attract-moment-title').text_content()==''
        assert page.locator('.attract-moment-media img, .attract-moment-media canvas').count()==0
        assert page.evaluate('momentWrites')==0
        assert not errors,errors
        print('PASS: verified-only idle Moments, unverified skip/no request, 20-second rotation, original and 8-bit photos, text-only story, mobile/tablet/landscape fit, signout and late-response cleanup, no writes')
    finally:
        page.close()

def test_trivia_rewind(browser,url):
    page=browser.new_page(viewport={'width':390,'height':844})
    try:
        page.clock.install(time=NOW)
        page.clock.pause_at(NOW+timedelta(seconds=1))
        page.goto(url)
        page.evaluate("document.querySelector('#arcade-attract-enabled').checked=false;document.querySelector('#arcade-attract-enabled').dispatchEvent(new Event('change'))")
        def render():
            return page.evaluate("async()=>{await window.arcadeTriviaAttract.prepare();return window.arcadeTriviaAttract.render(25000)}")
        day=page.locator('#attract-trivia-day')
        answer=page.locator('#attract-trivia-answer')
        # Each replay advances one day, even after the idle session is exited.
        for date in range(22,15,-1):
            assert render()
            assert day.text_content()==f'2026-12-{date}'
            assert answer.text_content()==''
            if date==22:
                go(page,14999)
                assert answer.text_content()==''
                go(page,1)
                assert answer.text_content()=='Mario'
            page.evaluate('window.arcadeTriviaAttract.clear()')
            assert answer.text_content()=='' and day.text_content()==''
        assert render() and day.text_content()=='2026-12-22'
        assert page.evaluate("triviaRequests.every(url=>url.endsWith('?range=week'))")
        # Missing completed days are skipped, not substituted with unplayed days.
        page.evaluate("window.arcadeTriviaAttract.clear();window.savedTrivia=structuredClone(triviaFixture);triviaFixture.items=triviaFixture.items.filter(item=>item.day!=='2026-12-21')")
        assert render() and day.text_content()=='2026-12-20'
        # Invalid dates, duplicates, a future question, and the active quiz are rejected.
        for bad_day in ['2026-12-23','2026-12-24','2026-12-15','2026-12-20','2026-12-99']:
            page.evaluate("(day)=>{window.arcadeTriviaAttract.clear();window.triviaFixture=structuredClone(savedTrivia);triviaFixture.items[0].day=day}",bad_day)
            assert not render()
            assert answer.text_content()==''
        # A replay may not reveal if midnight arrives before its timer completes.
        page.evaluate("window.arcadeTriviaAttract.clear();window.triviaFixture=structuredClone(savedTrivia)")
        assert render()
        go(page,14999)
        page.clock.set_system_time(datetime(2026,12,24,5,0,tzinfo=timezone.utc))
        go(page,1)
        assert answer.text_content()==''
        page.evaluate('window.arcadeTriviaAttract.clear()')
        assert not render()
        # The next Eastern day accepts a fresh rolling range.
        page.evaluate("window.arcadeTriviaAttract.clear();triviaFixture.valid_until='2026-12-25T05:00:00Z';triviaFixture.items=triviaFixture.items.filter(item=>item.day!=='2026-12-16');triviaFixture.items.unshift({day:'2026-12-23',prompt:'New closed question',answer:'New answer',fact:'New fact'})")
        assert render()
        assert day.text_content()=='2026-12-18'
        assert answer.text_content()==''
        page.evaluate('window.arcadeTriviaAttract.clear()')
        print('PASS: seven unique closed-day replays, wraparound, exit/reentry continuation, missing days, invalid/active dates, midnight cutoff and rollover')
    finally:
        page.close()


def test_legends_attract_expansion(browser,url):
    page=browser.new_page(viewport={'width':390,'height':844})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    try:
        page.clock.install(time=NOW)
        page.clock.pause_at(NOW+timedelta(seconds=1))
        page.goto(url)
        data={'updated':'2026-12-22','levels':[{'level':10,'color':'brown'},{'level':7,'color':'purple'},{'level':5,'color':'green'},{'level':4,'color':'black'}],
              'rows':[{'rank':i+1,'player':p,'points':1288-i*100,'level':10 if i==0 else 7 if i==1 else 5 if i<7 else 4,'rewardPending':i==0} for i,p in enumerate(['DON','SPC','RDG','DAY','FO','KAK','POD','VJG','BGR','MAB','GPS'])]}
        page.route('**/guy-night-rankings.json',lambda route:route.fulfill(json=data))
        page.evaluate("""()=>{
          window.fixtureBadges=[];
          window.__arcadeVerifiedPlayerPass=null;
          window.duelReads=0;window.weeklyReads=0;
          window.arcadeReadAttractDuels=async()=>{duelReads++;return [
            {key:'d1',challenger:'DON',opponent:'GPS',winner:'GPS',game:'Fixture Bowling',detail:'GPS WINS! DON 151 — GPS 168',at:'2026-12-21T18:00:00Z'},
            {key:'d2',challenger:'ABC',opponent:'DON',winner:null,game:'Fixture Tie',detail:'TIE GAME!',at:'2026-12-20T18:00:00Z'},
            {key:'bad',challenger:'DON',opponent:'GPS',winner:'ABC',game:'Unverified result',detail:'Never show',at:'2026-12-22T22:00:00Z'}
          ]};
          window.arcadeReadAttractSeason=()=>new Date().getUTCFullYear()<2027?{year:2027,state:'upcoming',rows:[]}:{year:2027,state:'active',asOf:'2027-01-02',rows:[{rank:1,player:'VJG',points:25,count:4},{rank:1,player:'DON',points:25,count:5},{rank:3,player:'SPC',points:10,count:2}]};
          window.arcadeReadAttractWeekly=async()=>{weeklyReads++;
            if(window.delayWeekly)await new Promise(resolve=>window.releaseWeekly=resolve);
            return {week_start:'2026-12-15',week_end:'2026-12-21',players:[
              {player:'DON',rank:1,correct:7,participation:7,active_streak:10},
              {player:'SPC',rank:1,correct:7,participation:7,active_streak:7},
              {player:'VJG',rank:3,correct:5,participation:7,active_streak:2},
              {player:'GPS',rank:4,correct:4,participation:6,active_streak:0}
            ]};
          };
        }""")
        durations={'trivia-yesterday':24000,'fun-fact':15000,'wanted':10000,'scumbag':10000,'hero':10000,'moments':20000,'guy-night':14000,'season-hunters':14000,'weekly-trivia':14000,'duel-results':16000,'neon-highway':12000,'cabinet-parade':12000,'pinball-frenzy':12000}
        def until(target):
            for _ in range(45):
                if stage(page)==target:return
                go(page,durations.get(stage(page),8500))
                if stage(page) in ['logo','duel','hub']:page.wait_for_timeout(100)
            raise AssertionError('Missing stage '+target+'; current '+str(stage(page)))
        def fits(selectors):
            for w,h in [(320,568),(390,844),(1024,600),(844,390)]:
                page.set_viewport_size({'width':w,'height':h})
                for sel in selectors:dimensions(page,sel)
            page.set_viewport_size({'width':390,'height':844})
        go(page,60000)
        page.wait_for_timeout(250)
        until('trophy')
        chest=page.locator('.attract-chest-scene')
        assert chest.is_visible() and page.locator('.attract-chest-lid').evaluate("el=>getComputedStyle(el).animationName")=='attract-chest-open'
        page.emulate_media(reduced_motion='reduce')
        assert page.locator('.attract-chest-scene .attract-trophy-icon').evaluate("el=>Number(getComputedStyle(el).opacity)")==1
        page.emulate_media(reduced_motion='no-preference')
        go(page,8500)
        until('guy-night')
        assert page.locator('#attract-gn-rows .attract-gn-row').count()==5
        assert page.locator('.attract-gn-brown').inner_text()=='LV 10'
        assert 'DON' in page.locator('#attract-gn-pending').inner_text()
        assert page.locator('.attract-gn-flag').first.inner_text()=='!'
        fits(['#attract-gn-rows','#attract-gn-meta'])
        go(page,14000)
        assert stage(page)=='vector-warp'
        fits(['.attract-warp-field','.attract-warp-title'])
        assert page.locator('.attract-warp-field i').first.evaluate("el=>getComputedStyle(el).animationName")=='attract-vector-fly'
        page.emulate_media(reduced_motion='reduce')
        assert page.locator('.attract-warp-field i').first.evaluate("el=>getComputedStyle(el).animationName")=='none'
        page.emulate_media(reduced_motion='no-preference')
        go(page,8500)
        assert stage(page)=='season-hunters'
        assert '2027' in page.locator('#attract-season-title').inner_text()
        assert 'JANUARY 1' in page.locator('#attract-season-message').inner_text()
        assert page.locator('#attract-season-rows').text_content()==''
        go(page,14000)
        assert stage(page)=='cabinet-parade'
        go(page,12000)
        assert stage(page)=='duel-results' and page.evaluate('weeklyReads')==0
        assert page.locator('#attract-duel-verdict').inner_text()=='GPS WINS!'
        assert '151' in page.locator('#attract-duel-detail').inner_text()
        assert page.locator('#attract-duel-right').evaluate("el=>el.classList.contains('attract-result-winner')")
        page.locator('#attract-duel-right img').wait_for(state='visible')
        fits(['.attract-result-versus','#attract-duel-detail'])
        assert page.evaluate('duelReads')==1
        page.keyboard.press('Escape')
        assert page.locator('#attract-duel-left img').get_attribute('src') is None
        # Calendar rollover and verified weekly recap. The next page includes lower-ranked players.
        page.clock.set_system_time(datetime(2027,1,2,18,tzinfo=timezone.utc))
        page.evaluate("window.__arcadeVerifiedPlayerPass={player:'DON'}")
        go(page,60000)
        page.wait_for_timeout(250)
        until('guy-night')
        assert 'KAK' in page.locator('#attract-gn-rows').inner_text()
        until('season-hunters')
        assert '25 PTS' in page.locator('#attract-season-rows').inner_text()
        assert page.locator('#attract-season-rows .attract-legends-rank').all_text_contents()==['#1','#1','#3']
        fits(['#attract-season-rows','#attract-season-meta'])
        go(page,14000)
        assert stage(page)=='cabinet-parade'
        go(page,12000)
        assert stage(page)=='weekly-trivia'
        assert page.locator('#attract-weekly-rows .attract-legends-rank').all_text_contents()==['#1','#1','#3','#4']
        assert 'PERFECT ATTENDANCE: 3' in page.locator('#attract-weekly-perfect').inner_text()
        streaks=page.locator('#attract-weekly-rows .attract-quiz-streak').all_text_contents()
        assert streaks==['🔥 10','🔥 7','🔥 2','0'],streaks
        assert page.evaluate('weeklyReads')==1
        fits(['#attract-weekly-rows','#attract-weekly-perfect','#attract-weekly-meta'])
        page.evaluate("window.__arcadeVerifiedPlayerPass=null;window.dispatchEvent(new Event('arcade-attract-weekly-invalidated'))")
        assert stage(page)=='duel-results'
        assert page.locator('#attract-weekly-rows').text_content()=='' and page.locator('#attract-weekly-perfect').text_content()==''
        assert page.locator('#attract-duel-verdict').inner_text()=='TIE GAME!'
        assert page.locator('#attract-duel-left .attract-result-portrait span').is_visible()
        page.keyboard.press('Escape')
        page.evaluate("window.__arcadeVerifiedPlayerPass={player:'DON'};window.delayWeekly=true")
        go(page,60000)
        page.wait_for_function("typeof window.releaseWeekly==='function'")
        page.keyboard.press('Escape')
        page.evaluate("window.releaseWeekly()")
        page.wait_for_timeout(100)
        assert page.locator('#arcade-attract').is_hidden()
        assert page.locator('#attract-weekly-rows').text_content()==''
        assert not errors,errors
        print('PASS: Guy Night real snapshot/level colors/flags/pagination, seasonal prelaunch and tied official ranking, weekly verification and logout/late response cleanup, completed duels with winner/tie/portrait fallback, two animations, phone/tablet/landscape layout')
    finally:
        page.close()


def test_retro_interludes(browser,url):
    page=browser.new_page(viewport={'width':390,'height':844})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    try:
        page.clock.install(time=NOW)
        page.clock.pause_at(NOW+timedelta(seconds=1))
        page.goto(url)
        # A removed game must not appear on the cabinet parade's marquees.
        inventory=json.loads((ROOT/'iscored-game-tags.json').read_text())
        inventory['active_ids']=[x for x in inventory['active_ids'] if str(x)!='112573']
        page.route('**/iscored-game-tags.json',lambda route:route.fulfill(json=inventory))
        page.evaluate("window.fixtureBadges=[]")
        durations={'trivia-yesterday':24000,'fun-fact':15000,'wanted':10000,'scumbag':10000,'hero':10000,'moments':20000,'guy-night':14000,'season-hunters':14000,'weekly-trivia':14000,'duel-results':16000,'neon-highway':12000,'cabinet-parade':12000,'pinball-frenzy':12000}
        def until(target):
            for _ in range(50):
                if stage(page)==target:return
                go(page,durations.get(stage(page),8500))
                if stage(page) in ['logo','duel','hub']:page.wait_for_timeout(100)
            raise AssertionError('Missing stage '+target+'; current '+str(stage(page)))
        def raster(selector):
            c=page.locator(selector)
            assert c.is_visible()
            assert c.evaluate("n=>n.width===384&&n.height===216")
            assert c.evaluate("""n=>{const p=n.getContext('2d').getImageData(0,0,n.width,n.height).data,s=new Set();for(let i=0;i<p.length;i+=4*53)s.add(p[i]+','+p[i+1]+','+p[i+2]);return s.size>18}"""),'Scene must be visibly rendered in multiple colors'
            for w,h in [(320,568),(390,844),(1024,600),(844,390)]:
                page.set_viewport_size({'width':w,'height':h})
                dimensions(page,selector)
                dimensions(page,selector.replace(' canvas',' .attract-retro-title'))
            page.set_viewport_size({'width':390,'height':844})
            return c
        def image(c):return c.evaluate('n=>n.toDataURL()')
        go(page,60000)
        page.wait_for_timeout(250)
        until('neon-highway')
        selector='[data-attract-stage="neon-highway"] canvas'
        road=raster(selector)
        first=image(road);go(page,800);assert image(road)!=first
        page.emulate_media(reduced_motion='reduce')
        page.wait_for_timeout(150)
        frozen=image(road);go(page,700);assert image(road)==frozen
        page.emulate_media(reduced_motion='no-preference')
        page.wait_for_timeout(100)
        first=image(road);go(page,500);assert image(road)!=first
        go(page,9999);assert stage(page)=='neon-highway'
        go(page,1);until('cabinet-parade')
        cab=raster('[data-attract-stage="cabinet-parade"] canvas')
        title=page.locator('[data-attract-stage="cabinet-parade"] .attract-retro-caption')
        active=page.evaluate('window.arcadeAttractExtras.cabinetGames().map(x=>x.name)')
        assert active and 'Pong' not in active
        initial_title=title.text_content()
        assert initial_title in active,(initial_title,active)
        first=image(cab);go(page,2400)
        assert title.text_content() in active and title.text_content()!=initial_title
        assert image(cab)!=first
        go(page,9600);until('pinball-frenzy')
        pin=raster('[data-attract-stage="pinball-frenzy"] canvas')
        first=image(pin);go(page,3500);assert image(pin)!=first
        # Leaving Attract Mode must stop the only active animation loop.
        page.keyboard.press('Escape')
        assert page.locator('#arcade-attract').is_hidden()
        stopped=image(pin);go(page,4000);assert image(pin)==stopped
        assert title.text_content()==''
        assert not errors,errors
        print('PASS: original highway/cabinet/pinball raster animations, responsive geometry, reduced-motion freeze/resume, actual filtered cabinet titles, fixed-stage timing, exit cancels rendering')
    finally:
        page.close()


def main():
    with TemporaryDirectory() as folder:
        directory=Path(folder)
        make_fixture(directory)
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=folder))
        Thread(target=server.serve_forever,daemon=True).start()
        try:
            url=f'http://127.0.0.1:{server.server_port}/fixture.html'
            with sync_playwright() as p:
                browser=p.chromium.launch(channel='chrome',headless=True)
                try:
                    test(browser,url)
                    test_trivia_rewind(browser,url)
                    test_legends_attract_expansion(browser,url)
                    test_retro_interludes(browser,url)
                    test_rival_embers(browser)
                    test_legends_hub_border(browser)
                    test_unified_legends_hub(browser,url)
                    test_private_moments(browser,url)
                    test_private_moments_attract(browser,url)
                finally:
                    browser.close()
        finally:
            server.shutdown()
if __name__=='__main__':
    main()
