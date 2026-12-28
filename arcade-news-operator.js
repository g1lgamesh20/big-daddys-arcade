// Mounted only after the Player Pass integration verifies the active DON administrator.
// The Edge Function independently verifies the caller on every request.
export function mountArcadeNewsOperator({host,supabase}){
  let active=true,busy=false,loaded=false,items=[],pending=null;
  const triggers=[];
  // Use the same fixed overlay pattern as the public News window rather
  // than nesting a native top-layer dialog above an existing mobile overlay.
  const dialog=document.createElement('div');
  dialog.className='arcade-news-manager-overlay';
  dialog.hidden=true;
  dialog.setAttribute('role','dialog');
  dialog.setAttribute('aria-modal','true');
  dialog.setAttribute('aria-labelledby','arcade-news-manager-heading');
  dialog.innerHTML='<div class="arcade-news-manager"><div class="news-manager-top"><h2 id="arcade-news-manager-heading">📰 MANAGE ARCADE NEWS</h2><button type="button" data-close aria-label="Close news manager">✕</button></div><form class="news-manager-composer"><h3>New bulletin</h3><label for="news-manager-title">Title</label><input id="news-manager-title" type="text" inputmode="text" maxlength="80" required placeholder="Bulletin title" autocomplete="off"><label for="news-manager-message">Message</label><textarea id="news-manager-message" maxlength="240" required rows="4" placeholder="What’s happening at the arcade?"></textarea><label class="news-manager-push"><input type="checkbox" checked> Send push notification to players</label><button type="submit" class="news-manager-publish">📣 PUBLISH NEWS</button></form><p class="news-manager-status" role="status" aria-live="polite"></p><div class="news-manager-list-heading"><h3>Published news</h3><button type="button" data-refresh>↻ REFRESH</button></div><div class="news-manager-list"></div></div>';
  document.body.append(dialog);
  const form=dialog.querySelector('form'),title=form.querySelector('#news-manager-title'),message=form.querySelector('textarea'),push=form.querySelector('[type="checkbox"]'),status=dialog.querySelector('[role="status"]'),list=dialog.querySelector('.news-manager-list'),refresh=dialog.querySelector('[data-refresh]');
  const say=t=>{if(active)status.textContent=t;};
  const publish=form.querySelector('[type="submit"]'),closeButton=dialog.querySelector('[data-close]');
  let previousOverflow='',opener=null;
  function close(){
    if(dialog.hidden)return;
    dialog.hidden=true;
    document.body.style.overflow=previousOverflow;
    if(opener?.isConnected)opener.focus({preventScroll:true});
    opener=null;
  }
  function setBusy(v){
    busy=v;
    // Fetching history, deleting a post, and waiting for a queued workflow
    // must never disable the keyboard or discard a draft. Lock mutations only.
    publish.disabled=v;
    list.setAttribute('aria-busy',String(v));
    refresh.disabled=v;
    for(const btn of list.querySelectorAll('button'))btn.disabled=v;
  }
  function render(){
    if(!active)return;
    list.replaceChildren();
    if(!items.length){list.textContent=loaded?'No published news.':'News has not been loaded yet.';return;}
    for(const item of items){
      const article=document.createElement('article'),heading=document.createElement('h4'),date=document.createElement('time'),body=document.createElement('p'),remove=document.createElement('button');
      heading.textContent=item.title;
      date.textContent=item.created_at&&!Number.isNaN(Date.parse(item.created_at))?new Date(item.created_at).toLocaleString():'';
      body.textContent=item.message;
      remove.type='button';remove.className='news-manager-delete';remove.textContent='DELETE';remove.setAttribute('aria-label','Delete '+item.title);remove.disabled=busy;
      remove.addEventListener('click',()=>{
        if(!active||busy)return;
        if(!window.confirm('Delete “'+item.title+'” from Arcade News? Previously delivered push notifications cannot be recalled.'))return;
        void submit({action:'delete',bulletin_id:item.id,confirm_delete:true},item.title);
      });
      article.append(heading,date,body,remove);list.append(article);
    }
  }
  async function call(body){
    const {data,error}=await supabase.functions.invoke('arcade-news-operator',{body});
    if(error||data?.ok!==true){
      let explanation=data?.error;
      try{if(!explanation&&error?.context instanceof Response)explanation=(await error.context.json())?.error;}catch{}
      throw Error(explanation||'News service unavailable. Refresh before trying again.');
    }
    return data;
  }
  function useItems(bulletins){if(Array.isArray(bulletins)){items=bulletins;loaded=true;render();}}
  async function reload(){
    if(!active||busy)return;
    setBusy(true);say('Loading published news…');
    try{
      const data=await call({action:'list'});if(!active)return;
      useItems(data.bulletins);
      say(pending?'A previous request may still be processing. Check the list before submitting it again.':items.length+' published '+(items.length===1?'bulletin.':'bulletins.'));
      if(pending&&matches(pending))finish(pending,true);
    }catch(e){say(e.message);}
    finally{if(active)setBusy(false);}
  }
  function matches(a){return loaded&&(a.action==='publish'?items.some(b=>b.id===a.bulletin_id&&b.title===a.title&&b.message===a.message):!items.some(b=>b.id===a.bulletin_id));}
  function finish(a,pushUnknown=false){
    pending=null;
    if(a.action==='publish'){
      if(title.value.trim()===a.title&&message.value.trim()===a.message){title.value='';message.value='';}
      say('Published to Arcade News.'+(a.send_push?(pushUnknown?' Push delivery was not confirmed.':' Push request completed.'):' No push sent.')+' The public feed may take a moment to update.');
    }else say('Deleted from Arcade News. The public feed may take a moment to update.');
    window.dispatchEvent(new CustomEvent('arcade-news-changed',{detail:{bulletins:items}}));
  }
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function submit(a,label){
    if(!active||busy)return;
    // Never auto-retry an operation with an uncertain outcome. Reuse the same
    // publish ID if DON manually retries the same unchanged draft.
    if(pending){
      if(!window.confirm('A previous news request was not confirmed. Check published news first. Continue anyway?'))return;
      if(a.action==='publish'&&pending.action==='publish'&&pending.title===a.title&&pending.message===a.message)a.bulletin_id=pending.bulletin_id;
    }
    pending=a;setBusy(true);say(a.action==='publish'?'Publishing '+label+'…':'Deleting '+label+'…');
    try{
      const result=await call(a);if(!active)return;
      say('Request accepted. Waiting for the news archive to update…');
      for(let n=0;n<24&&active;n++){
        if(n>0||!result.already_done)await delay(n===0?1800:4000);
        if(!active)return;
        try{
          if(result.run_id){
            const run=await call({action:'status',run_id:result.run_id});
            if(!active)return;
            if(run.status!=='completed')continue;
            useItems(run.bulletins);
            // Archive publication can succeed even if a later push step failed.
            if(matches(a)){finish(a,run.conclusion!=='success');return;}
            if(run.conclusion!=='success'){pending=null;say('The workflow did not complete successfully. The requested change was not found in the archive. Refresh before retrying.');return;}
          }else{
            const data=await call({action:'list'});if(!active)return;useItems(data.bulletins);
            if(matches(a)){finish(a,true);return;}
          }
        }catch{/* Transient status failures do not cause another dispatch. */}
      }
      say('The request may still be processing. Refresh in a moment to confirm the change. No automatic retry was sent.');
    }catch(e){say(e.message);}
    finally{if(active)setBusy(false);}
  }
  form.addEventListener('submit',e=>{
    e.preventDefault();
    if(!active||busy||!title.value.trim()||!message.value.trim())return;
    void submit({action:'publish',title:title.value.trim(),message:message.value.trim(),send_push:push.checked,bulletin_id:crypto.randomUUID()},'“'+title.value.trim()+'”');
  });
  refresh.addEventListener('click',()=>void reload());
  closeButton.addEventListener('click',close);
  dialog.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return;}
    if(e.key==='Tab'){
      const focusable=[...dialog.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled)')];
      const first=focusable[0],last=focusable.at(-1);
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
    }
  });
  // A direct, trusted tap is allowed to focus either input (including iOS PWA).
  for(const field of [title,message])field.addEventListener('click',()=>{
    if(document.activeElement!==field)field.focus();
  });
  const open=e=>{
    if(!active)return;
    if(dialog.hidden){
      opener=e?.currentTarget||document.activeElement;
      previousOverflow=document.body.style.overflow;
      dialog.hidden=false;
      document.body.style.overflow='hidden';
      closeButton.focus({preventScroll:true});
    }
    if(!busy)void reload();
  };
  function attach(slot){
    if(!slot||triggers.some(b=>b.parentElement===slot))return;
    const btn=document.createElement('button');btn.type='button';btn.className='arcade-manage-news-button';btn.textContent='📰 MANAGE NEWS';btn.addEventListener('click',open);slot.append(btn);triggers.push(btn);
  }
  const attachNews=()=>attach(document.getElementById('arcade-news-admin-slot'));
  attach(host);attachNews();window.addEventListener('arcade-news-ready',attachNews);
  return ()=>{active=false;window.removeEventListener('arcade-news-ready',attachNews);close();triggers.forEach(b=>b.remove());dialog.remove();};
}
