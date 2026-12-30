/* Daily Retro Trivia: presentation only. All official questions, timing and results
   come from the authenticated Edge Function. No answer data in storage or cache. */
export const ROUND_MS = 25000;
const available = new Set(['ready','playing','finished','day_ending']);
const validChoices = data => typeof data?.prompt === 'string' &&
  Array.isArray(data.choices) && data.choices.length === 4 && data.choices.every(s => typeof s === 'string');
export function remainingMs(data, elapsed, roundTrip=0) {
  const deadline=Date.parse(data?.deadline), server=Date.parse(data?.server_now);
  if(!Number.isFinite(deadline)||!Number.isFinite(server))return 0;
  return Math.max(0,Math.min(ROUND_MS,deadline-server-Math.max(0,elapsed)-Math.max(0,roundTrip)));
}
export function rankTrivia(players) {
  const sorted=(Array.isArray(players)?players:[]).filter(p=>typeof p?.player==='string'&&
    Number.isInteger(p.correct)&&Number.isInteger(p.attempts)&&Number.isInteger(p.longest_streak)&&
    p.attempts>0&&p.correct>=0&&p.correct<=p.attempts&&p.longest_streak>=0)
    .sort((a,b)=>b.correct-a.correct||a.player.localeCompare(b.player));
  return sorted.map((p,i)=>({...p,rank:i&&p.correct===sorted[i-1].correct?sorted.findIndex(x=>x.correct===p.correct)+1:i+1,
    accuracy:Math.round(100*p.correct/p.attempts)}));
}
export function createTriviaAPI(supabase) {
  return async (action,extra={})=>{
    const {data:session,error:sessionError}=await supabase.auth.getSession();
    if(sessionError)throw Error('Session unavailable');
    if(!session?.session?.access_token)return {state:'pass_required'};
    const body={action};
    if(action==='answer'){body.day=extra.day;body.choice=extra.choice;}
    const {data,error}=await supabase.functions.invoke('daily-retro-trivia',{body});
    if(error){
      if(error.context?.status===401)return {state:'pass_required'};
      if(error.context?.status===403)return {state:'forbidden'};
      throw Error('Trivia service unavailable');
    }
    if(!data||typeof data.state!=='string')throw Error('Invalid trivia response');
    return data;
  };
}
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
const button=(text,fn,cls='trivia-action')=>{const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b;};
function sourceLink(url) {
  try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)return null;
    const a=el('a','Source ↗','trivia-source');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a;
  }catch{return null;}
}
const messages={
  disabled:'Daily Retro Trivia is not open yet.',
  pass_required:'An active Player Pass is required.',
  bank_not_ready:'The question bank is not ready.',
  bank_empty:'No questions are available right now.',
  day_ending:'A new question arrives at midnight Eastern. Come back tomorrow!',
  day_changed:'The arcade day has changed. Check status for the next question.',
  unavailable:'Trivia is temporarily unavailable.',
  invalid:'The request could not be confirmed. Check your status.',
  not_started:'No attempt was found. Check today’s status.',
  forbidden:'This action requires verified operator access.'
};
export function createTriviaDialog(api,{preview=false,onState=()=>{},onClose=()=>{}}={}) {
  const dialog=el('dialog',undefined,'trivia-dialog');
  dialog.setAttribute('aria-label',preview?'Daily Retro Trivia practice preview':'Daily Retro Trivia');
  const shell=el('div',undefined,'trivia-shell'),head=el('header',undefined,'trivia-header'),heading=el('h2','DAILY RETRO TRIVIA');
  head.append(heading,button('×',()=>dialog.close(),'trivia-close'));head.lastChild.setAttribute('aria-label','Close trivia');
  const previewLabel=el('p','PRACTICE PREVIEW • NO OFFICIAL ATTEMPT','trivia-preview-label');
  const content=el('div',undefined,'trivia-content');
  const notice=el('p','','trivia-notice');notice.setAttribute('role','status');
  shell.append(head);if(preview)shell.append(previewLabel);shell.append(content,notice);dialog.append(shell);document.body.append(dialog);
  let generation=0,busy=false,timer=null,current=null,startedAt=0,rtt=0,lastSecond=null,returnFocus=null;
  let paused=false,disposed=false,lastAwardRefreshDay=null;
  function stop(){if(timer!==null){clearInterval(timer);timer=null;}}
  function clear(){stop();delete dialog.dataset.triviaState;current=null;lastAwardRefreshDay=null;busy=false;content.replaceChildren();notice.textContent='';}
  function controls(){return [...content.querySelectorAll('button')];}
  function disable(){controls().forEach(b=>b.disabled=true);}
  function focus(node){if(dialog.open&&!document.hidden)node?.focus({preventScroll:true});}
  function retry(message,action='status'){
    stop();content.replaceChildren(el('p',message,'trivia-message'),button(action==='leaderboard'?'RETRY LEADERBOARD':'CHECK STATUS',()=>request(action)));
    notice.textContent='No extra time or attempt is granted.';focus(content.querySelector('button'));
  }
  function footer(){const row=el('div',undefined,'trivia-footer');row.append(button('TRIVIA LEADERBOARD',()=>request('leaderboard'),'trivia-secondary'));return row;}
  function ready(data){
    content.replaceChildren(el('div','?','trivia-question-mark'),el('h3','Ready to play?','trivia-prompt'),
      el('p','One question. Four choices. 25 seconds.','trivia-rules'),
      el('p','Your timer begins only when you press Start. One official attempt per day. New question at midnight Eastern.','trivia-detail'),
      button('START • 25 SECONDS',()=>request('start')),footer());
    focus(content.querySelector('button'));
  }
  function question(data,finished){
    if(!validChoices(data)){retry('Question could not be loaded.');return;}
    content.replaceChildren();
    if(!finished){
      const clock=el('div',undefined,'trivia-clock');
      const seconds=el('span','25','trivia-seconds');seconds.setAttribute('aria-label','Seconds remaining');
      const track=el('div',undefined,'trivia-track');track.setAttribute('aria-hidden','true');
      const bar=el('div',undefined,'trivia-bar');track.append(bar);
      clock.append(seconds,el('span','SECONDS LEFT','trivia-clock-label'),track);content.append(clock);
    }else{
      const result=el('div',data.correct?'CORRECT!':data.selected==null?'TIME’S UP!':'NOT QUITE!','trivia-result '+(data.correct?'is-correct':'is-incorrect'));
      result.setAttribute('role','status');content.append(result);
    }
    if(data.category&&!finished)content.append(el('p',data.category,'trivia-category'));
    content.append(el('h3',data.prompt,'trivia-prompt'));
    const grid=el('div',undefined,'trivia-choices');
    data.choices.forEach((choice,i)=>{
      const b=button('',()=>choose(i+1),'trivia-choice');
      b.append(el('span',String.fromCharCode(65+i),'trivia-letter'),el('span',choice));
      if(finished){
        b.disabled=true;
        if(data.correct_choice===i+1){b.classList.add('correct-choice');b.append(el('span',data.selected===i+1?'✓ Correct • Your pick':'✓ Correct','trivia-choice-status'));}
        else if(data.selected===i+1){b.classList.add('wrong-choice');b.append(el('span','✕ Your pick','trivia-choice-status'));}
      }
      grid.append(b);
    });
    content.append(grid);
    if(finished){
      const summary=el('div',undefined,'trivia-review-summary');
      const correct=el('p');correct.append(el('strong','Correct answer: '),el('span',data.choices[data.correct_choice-1]||'Unavailable'));
      const recorded=el('p');recorded.append(el('strong','Your recorded answer: '),el('span',data.selected==null?'No answer — time expired':data.choices[data.selected-1]||'Unavailable'));
      summary.append(correct,recorded);content.append(summary);
      const fact=el('div',undefined,'trivia-fact');fact.append(el('strong','DID YOU KNOW?'),el('p',data.explanation||''));
      const a=sourceLink(data.source);if(a&&!preview)fact.append(a);
      content.append(fact,el('p',preview?'Practice result only.':'Today’s attempt is complete. Check back tomorrow for a new question!','trivia-detail'),footer());
      if(preview)content.append(button('PLAY PRACTICE AGAIN',()=>request('reset')));
      focus(content.querySelector('.trivia-secondary'));
    }else{
      lastSecond=null;paused=document.hidden;if(paused)disable();else tick();
      if(current?.state==='playing'&&!busy&&!paused)timer=setInterval(tick,100);
      if(!busy&&!paused)focus(grid.querySelector('button'));
    }
  }
  function tick(){
    if(!dialog.open||current?.state!=='playing'||busy||paused)return;
    const left=remainingMs(current,performance.now()-startedAt,rtt);
    const seconds=Math.ceil(left/1000),clock=content.querySelector('.trivia-clock');
    if(!clock)return;
    if(seconds!==lastSecond){clock.querySelector('.trivia-seconds').textContent=String(seconds).padStart(2,'0');lastSecond=seconds;}
    clock.querySelector('.trivia-bar').style.width=(100*left/ROUND_MS)+'%';
    clock.classList.toggle('urgent',left<=5000);
    if(left===0){
      paused=true;disable();stop();notice.textContent='Checking the official result…';
      const id=generation;
      // Conservative timer may reach zero just before the server deadline. Wait
      // briefly before status; the server remains the only authority.
      setTimeout(()=>{if(id===generation&&dialog.open&&!busy)request('status');},350);
    }
  }
  function choose(choice){
    if(busy||paused||current?.state!=='playing'||remainingMs(current,performance.now()-startedAt,rtt)<=0)return;
    request('answer',{day:current.day,choice});
  }
  function weeklyRecap(data){
    const r=data.weekly_recap;
    if(!r||!/^\d{4}-\d{2}-\d{2}$/.test(r.week_start)||!/^\d{4}-\d{2}-\d{2}$/.test(r.week_end)||!Array.isArray(r.players))return;
    const rows=r.players.filter(p=>typeof p?.player==='string'&&Number.isInteger(p.rank)&&p.rank>0&&Number.isInteger(p.correct)&&p.correct>=0&&p.correct<=7&&Number.isInteger(p.participation)&&p.participation>=p.correct&&p.participation<=7&&Number.isInteger(p.active_streak)&&p.active_streak>=0);
    if(!rows.length)return;
    const section=el('section',undefined,'trivia-fact');
    section.append(el('h3','🕹️ WEEKLY RECAP','trivia-prompt'),el('p',r.week_start+' – '+r.week_end+' (Eastern)','trivia-detail'));
    const wrap=el('div',undefined,'trivia-table-wrap'),table=el('table',undefined,'trivia-table'),head=el('thead'),hr=el('tr');
    ['Rank','Player','Correct','Played','🔥 Streak'].forEach(t=>{const th=el('th',t);th.scope='col';hr.append(th);});head.append(hr);
    const body=el('tbody');
    rows.forEach(p=>{const tr=el('tr');[(['','🥇','🥈','🥉'][p.rank]||p.rank),p.player,p.correct+'/7',p.participation+'/7',p.active_streak].forEach(v=>tr.append(el('td',String(v))));body.append(tr);});
    table.append(head,body);wrap.append(table);section.append(wrap);
    const perfect=rows.filter(p=>p.correct===7).map(p=>p.player),attendance=rows.filter(p=>p.participation===7).map(p=>p.player);
    if(perfect.length)section.append(el('p','🏆 Perfect Week: '+perfect.join(', ')));
    if(attendance.length)section.append(el('p','📅 Perfect Attendance: '+attendance.join(', ')));
    section.append(el('p','Streaks as of Monday night. Equal correct totals share a rank.','trivia-detail'));
    content.append(section);
  }
  function leaderboard(data){
    content.replaceChildren(el('h3','TRIVIA LEADERBOARD','trivia-prompt'));
    weeklyRecap(data);
    content.append(el('h3','LIFETIME STANDINGS','trivia-prompt'));
    const rows=rankTrivia(data.players);
    if(!rows.length)content.append(el('p','No completed attempts yet.','trivia-detail'));
    else{
      const wrapper=el('div',undefined,'trivia-table-wrap'),table=el('table',undefined,'trivia-table');
      const thead=el('thead'),hr=el('tr');['Rank','Player','Correct','Accuracy','Best streak'].forEach(t=>{const th=el('th',t);th.scope='col';hr.append(th);});thead.append(hr);
      const tbody=el('tbody');rows.forEach(p=>{
        const tr=el('tr');
        [p.rank,p.player,p.correct,p.accuracy+'%',p.longest_streak].forEach((v,i)=>{
          const td=el('td',String(v));
          if(i===1&&p.played_today===true&&typeof p.correct_today==='boolean'){
            td.classList.add(p.correct_today?'trivia-played-today':'trivia-incorrect-today');
            td.setAttribute('aria-label',p.player+(p.correct_today?' — correct today':' — incorrect or timed out today'));
          }
          tr.append(td);
        });
        tbody.append(tr);
      });table.append(thead,tbody);wrapper.append(table);content.append(wrapper);
      const legend=el('p',undefined,'trivia-detail trivia-played-legend');
      legend.append(el('span','Green = correct','trivia-played-today'),document.createTextNode(' · '),el('span','Pink = incorrect / timed out','trivia-incorrect-today'),document.createTextNode(' · White = not played today'));
      content.append(legend);
    }
    content.append(el('p','Ranked by lifetime correct answers. Equal totals share a rank.','trivia-detail'),button('BACK TO TODAY',()=>request('status')));
    focus(content.querySelector('button'));
  }
  function render(data){
    current=data;dialog.dataset.triviaState=data.state;notice.textContent='';stop();onState(data.state);
    if(!preview&&data.state==='finished'&&data.day!==lastAwardRefreshDay){
      lastAwardRefreshDay=data.day;window.arcadeInvalidateTriviaAwards?.();
      window.dispatchEvent(new Event('arcade-trivia-awards-changed'));
    }
    if(data.state==='ready')ready(data);
    else if(data.state==='playing')question(data,false);
    else if(data.state==='finished')question(data,true);
    else if(data.state==='leaderboard')leaderboard(data);
    else{
      content.replaceChildren(el('p',messages[data.state]||'Trivia is temporarily unavailable.','trivia-message'));
      if(!['disabled','pass_required','forbidden'].includes(data.state))content.append(button('CHECK STATUS',()=>request('status')));
    }
  }
  async function request(action,extra={}){
    if(disposed||!dialog.open||busy)return;
    const id=++generation;busy=true;paused=false;stop();disable();
    if(action==='answer')notice.textContent='Locking in your answer…';
    else{content.replaceChildren(el('p','Connecting to trivia…','trivia-message'));notice.textContent='';}
    const sent=performance.now();let timeout;
    try{
      // A timed-out answer/start is never replayed automatically; reconnect via
      // read-only status to reconcile the server's original attempt.
      const data=await Promise.race([api(action,extra),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Timeout')),8000);})]);
      if(id!==generation||!dialog.open||disposed)return;
      startedAt=performance.now();rtt=startedAt-sent;busy=false;render(data);
    }catch{
      if(id!==generation||!dialog.open||disposed)return;
      busy=false;retry('Connection interrupted. Check the official status before continuing.',action==='leaderboard'?'leaderboard':'status');
    }finally{clearTimeout(timeout);}
  }
  function resume(){
    if(dialog.open&&!document.hidden&&!disposed){
      if(current?.state==='playing'||busy){
        // Reconcile after a sleep/tab switch. Never revive a stale local clock.
        if(busy)return;
        paused=true;disable();request('status');
      }else if(!preview)request(current?.state==='leaderboard'?'leaderboard':'status');
    }
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&current?.state==='playing'){paused=true;disable();stop();}else resume();});
  window.addEventListener('pageshow',resume);
  dialog.addEventListener('close',()=>{if(dialog.open)return;++generation;clear();paused=false;returnFocus?.focus?.();returnFocus=null;onClose();});
  return {
    open(page='status'){if(disposed||dialog.open)return;returnFocus=document.activeElement;dialog.showModal();request(page==='leaderboard'?'leaderboard':'status');},
    close(){if(dialog.open){++generation;clear();dialog.close();}},
    refresh:resume,
    get isOpen(){return dialog.open;}
  };
}
export function mountDailyRetroTrivia({supabase}) {
  const launch=document.getElementById('daily-retro-trivia-open');if(!launch)return;
  const leaders=document.getElementById('trivia-leaderboard-open');
  const showDestinations=visible=>{launch.hidden=!visible;if(leaders)leaders.hidden=!visible;};
  const api=createTriviaAPI(supabase);let discovery=0,userId=null,active=false;
  // Same authenticated leaderboard action as the normal screen, never a quiz attempt.
  let recapEpoch=0;
  const invalidateRecap=()=>{recapEpoch++;window.dispatchEvent(new Event('arcade-attract-weekly-invalidated'));};
  window.arcadeReadAttractWeekly=async()=>{
    const identity=window.__arcadeVerifiedPlayerPass?.player;
    if(!identity)return null;
    const ticket=recapEpoch,data=await api('leaderboard');
    if(ticket!==recapEpoch||identity!==window.__arcadeVerifiedPlayerPass?.player||data.state!=='leaderboard')return null;
    return data.weekly_recap||null;
  };
  window.addEventListener('arcade-player-pass-verification-started',invalidateRecap);
  window.addEventListener('arcade-player-pass-verification-failed',invalidateRecap);
  let pendingDeepLink=window.location?.hash==='#trivia-leaderboard';
  const setVisible=state=>{
    if(available.has(state)){active=true;showDestinations(true);}
    else if(['disabled','pass_required','forbidden','bank_not_ready','bank_empty'].includes(state)){active=false;showDestinations(false);return;}
    else return; // Temporary connection/status failures must not remove an available destination.
    // Preserve the fixed menu label; a completed attempt remains reviewable.
    launch.title=state==='finished'?'Review today’s result':state==='playing'?'Resume today’s attempt':'Play today’s trivia question';
  };
  const quiz=createTriviaDialog(api,{onState:state=>{if(state!=='leaderboard')setVisible(state);},onClose:()=>void refresh()});
  function openLinkedLeaderboard(){
    if(!pendingDeepLink||!active||quiz.isOpen)return;
    pendingDeepLink=false;
    if(window.location?.hash==='#trivia-leaderboard')window.history?.replaceState(null,'',window.location.pathname+window.location.search);
    ++discovery;quiz.open('leaderboard');
  }
  window.addEventListener('hashchange',()=>{if(window.location?.hash==='#trivia-leaderboard'){pendingDeepLink=true;openLinkedLeaderboard();if(!active)void refresh();}});
  async function refresh(){
    const id=++discovery;
    if(quiz.isOpen)return;
    try{const data=await api('status');if(id===discovery&&!quiz.isOpen){setVisible(data.state);openLinkedLeaderboard();}}
    catch{if(id===discovery&&!active)showDestinations(false);}
  }
  launch.addEventListener('click',()=>{++discovery;quiz.open();});
  leaders?.addEventListener('click',()=>{++discovery;quiz.open('leaderboard');});
  window.addEventListener('arcade-player-pass-activated',()=>{void refresh();});
  window.addEventListener('arcade-player-pass-verification-started',()=>{if(!quiz.isOpen)void refresh();});
  window.addEventListener('pageshow',()=>void refresh());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
  supabase.auth.onAuthStateChange((event,session)=>{
    const next=session?.user?.id||null;
    if(next!==userId||event==='SIGNED_OUT'){
      userId=next;++discovery;active=false;invalidateRecap();showDestinations(false);quiz.close();
    }
    // Don't await Supabase calls inside an auth callback.
    if(next&&event!=='TOKEN_REFRESHED')setTimeout(refresh,0);
  });
  const easternDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  let lastDay=easternDay();
  const rollover=setInterval(()=>{const day=easternDay();if(day!==lastDay&&!document.hidden){lastDay=day;if(quiz.isOpen)quiz.refresh();else void refresh();}},1000);
  rollover?.unref?.(); // Node harness only; browsers return a numeric interval ID.
  void refresh();
}
function practiceAPI(){
  let state='ready',deadline=0,selected=null;
  const question={day:'practice',prompt:'Practice round: which symbol is a star?',category:'Interface practice',choices:['Circle ○','Star ★','Triangle △','Square □']};
  return async function(action,extra={}){
    if(action==='reset'){state='ready';selected=null;return {state};}
    if(action==='leaderboard')return {state:'leaderboard',players:[{player:'DEMO A',correct:8,attempts:10,longest_streak:4,played_today:true,correct_today:true},{player:'DEMO B',correct:8,attempts:12,longest_streak:3,played_today:false,correct_today:false},{player:'DEMO C',correct:5,attempts:8,longest_streak:2,played_today:true,correct_today:false}]};
    if(action==='start'&&state==='ready'){deadline=Date.now()+ROUND_MS;state='playing';}
    if(state==='playing'&&Date.now()>=deadline)state='finished';
    if(action==='answer'&&state==='playing'){selected=extra.choice;state='finished';}
    if(state==='ready')return {state};
    if(state==='finished')return {...question,state,selected,correct:selected===2,correct_choice:2,explanation:'This is a synthetic interface demonstration, not a question from the official bank.'};
    return {...question,state,deadline:new Date(deadline).toISOString(),server_now:new Date().toISOString()};
  };
}
let practiceDialog;
window.addEventListener('arcade-verified-admin-changed',event=>{if(event.detail?.verified!==true)practiceDialog?.close();});
export function mountTriviaOperator({host,supabase}){
  const api=createTriviaAPI(supabase),section=el('section',undefined,'trivia-operator');
  section.append(el('h3','DAILY RETRO TRIVIA'));
  const status=el('p','Checking private question stock…');status.setAttribute('role','status');
  const refresh=button('CHECK QUESTION STOCK',load,'trivia-secondary');
  const preview=button('PRACTICE PREVIEW',()=>{
    if(!practiceDialog)practiceDialog=createTriviaDialog(practiceAPI(),{preview:true});
    practiceDialog.open();
  },'trivia-secondary');
  preview.disabled=true;
  section.append(status,refresh,preview,el('p','Practice does not access the real question bank, award trophies, or create attempts.','trivia-detail'));host.append(section);
  async function load(){
    refresh.disabled=true;preview.disabled=true;
    try{
      const data=await api('stock');
      if(!section.isConnected)return;
      if(data.state!=='stock')throw Error('Not authorized');
      status.textContent=data.unused+' unused / '+data.total+' total • '+(data.enabled?'LIVE':'DISABLED')+(data.low_stock?' • REFILL NEEDED (60 or fewer unused)':' • Stock healthy');
      status.classList.toggle('trivia-stock-low',!!data.low_stock);preview.disabled=false;
    }catch{if(section.isConnected){status.textContent='Stock unavailable. Verify DON access and try again.';status.classList.remove('trivia-stock-low');}}
    finally{if(section.isConnected)refresh.disabled=false;}
  }
  void load();
}
