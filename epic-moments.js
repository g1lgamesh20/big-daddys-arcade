/* Private Epic Man Cave Moments and authenticated public-activity discussions.
 * No member photo, comment body, token or image URL is persisted in the PWA cache. */
const BUCKET='arcade-moments-private';
const CHOICES=[['heart','❤️','Love it'],['invader','👾','Like it'],['joystick','🕹️','Great play'],['gamepad','🎮','Game on'],['quarter','🪙','Give Props'],['trophy','🏆','Legendary'],['poop','💩','Dislike'],['angry','😡','Salty']];
const MOMENT_CHOICES=[['laugh','😂','LOL'],['poop','💩','Poop'],['angry','😡','Angry'],['puke','🤮','Puke'],['sad','😢','Sad'],['heart','❤️','Love it'],['wow','😮','Wow!'],['thumbsup','👍','Nice!']];
const isMomentThread=k=>/^moment(?:_photo)?:/.test(k||'');
const choiceFor=(key,data)=>isMomentThread(key)?[...MOMENT_CHOICES,...CHOICES.filter(x=>!MOMENT_CHOICES.some(y=>x[0]===y[0])&&(data?.reactions?.[x[0]]||data?.mine===x[0]))]:CHOICES;
const validPostId=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const dayET=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const validTarget=k=>typeof k==='string'&&/^(moment|moment_photo|news|award|duel|community):[A-Za-z0-9:_-]{1,175}$/.test(k);
const el=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x};
const button=(text,fn,cls='mom-button')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b};
const fmtDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')?new Date(value+'T12:00:00').toLocaleDateString(undefined,{month:'long',day:'numeric',year:'numeric'}):'';
const fmtTime=value=>Number.isFinite(Date.parse(value))?new Date(value).toLocaleString():'';
export async function compressMomentPhoto(file){
 if(!file||!file.type.startsWith('image/')||file.size>25*1024*1024)throw Error('Select an image under 25 MB.');
 let source,objectURL;
 try{
  if(typeof createImageBitmap==='function'){try{source=await createImageBitmap(file,{imageOrientation:'from-image'});}catch{}}
  if(!source){objectURL=URL.createObjectURL(file);const image=new Image();image.src=objectURL;await image.decode();source=image;}
  const sw=source.width||source.naturalWidth,sh=source.height||source.naturalHeight;
  if(!sw||!sh)throw Error('Photo could not be read.');
  const scale=Math.min(1,1600/Math.max(sw,sh)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(sw*scale));canvas.height=Math.max(1,Math.round(sh*scale));
  const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Photo conversion unavailable.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(source,0,0,canvas.width,canvas.height);
  for(const quality of [.88,.75,.62,.50]){
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
   if(blob&&blob.size<=2*1024*1024)return blob;
  }
  throw Error('Photo could not be compressed below the upload limit.');
 }finally{source?.close?.();if(objectURL)URL.revokeObjectURL(objectURL);}
}

// Original JPEG stays untouched; deterministic 256-color RGB332 with ordered
// dithering and nearest-neighbor enlargement yields arcade-style pixel blocks.
export function pixelateMomentPhoto(source){
 const w=source.naturalWidth||source.width,h=source.naturalHeight||source.height;
 if(!w||!h)throw Error('Photo not loaded yet.');
 const scale=Math.min(1,112/Math.max(w,h)),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
 const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});if(!ctx)throw Error('8-bit display unavailable.');
 ctx.imageSmoothingEnabled=true;ctx.drawImage(source,0,0,canvas.width,canvas.height);
 const img=ctx.getImageData(0,0,canvas.width,canvas.height),pixels=img.data;
 const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
 for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
  const i=(y*canvas.width+x)*4,d=(bayer[(y%4)*4+x%4]-7.5)/16;
  for(let channel=0;channel<3;channel++){const levels=channel===2?3:7;const v=Math.min(255,Math.max(0,pixels[i+channel]+d*255/levels));pixels[i+channel]=Math.round(Math.round(v*levels/255)*255/levels);}
 }
 ctx.putImageData(img,0,0);canvas.className='mom-photo mom-pixel-photo';canvas.setAttribute('role','img');canvas.setAttribute('aria-label','8-bit version of the Man Cave photo');return canvas;
}
export function mountArcadeMoments({supabase}){
 const launcher=document.getElementById('arcade-moments-open');if(!launcher||!supabase||launcher.dataset.mounted)return;
 launcher.dataset.mounted='true';
 let generation=0,postEpoch=0,privateURLS=new Set(),loaded=0,more=true,loading=false,editing=null,draft=null,submitting=false,postsPending=false,latestOwner='',target=null,threadBusy=false,threadGeneration=0,alertsPending=null,focusedId=null,hubPageCount=1,hubRefreshQueued=false;
 const storage=supabase.storage.from(BUCKET);
 async function action(name,payload={}){
  const {data,error}=await supabase.rpc('arcade_moments_action',{p_action:name,p_payload:payload});
  if(error)throw Error(error.code==='42501'?'An active Player Pass is required.':'The archive could not complete that request. Please try again.');
  if(data?.ok!==true&&data?.code!=='target_unregistered')throw Error('The archive is temporarily unavailable.');
  return data;
 }
 async function threadAction(name,payload){
  let data=await action(name,payload);
  if(data?.code==='target_unregistered'&&/^(news|award):/.test(payload.target)){
   const r=await supabase.functions.invoke('arcade-social-thread-target',{body:{target:payload.target}});
   if(r.error||r.data?.ok!==true)throw Error('This post is no longer available for discussion.');
   data=await action(name,payload);
  }
  if(data?.ok!==true)throw Error('Discussion unavailable.');return data;
 }
 function clearURLs(){for(const u of privateURLS)URL.revokeObjectURL(u);privateURLS.clear();}
 function makeURL(blob){const u=URL.createObjectURL(blob);privateURLS.add(u);return u;}
 function releaseImage(img){const u=img?.getAttribute('src');if(u&&privateURLS.has(u)){URL.revokeObjectURL(u);privateURLS.delete(u);}img?.removeAttribute('src');}
 const page=el('dialog','mom-page');page.id='epic-moments-page';page.setAttribute('aria-label','Epic Man Cave Moments');
 const bar=el('div','mom-top');const close=button('✕ CLOSE',()=>{if(!submitting)page.close();},'mom-close');bar.append(close);
 const banner=el('div','mom-banner'),pic=el('img','mom-header-image');pic.alt='Epic! Man Cave Moments — 8-bit group portrait';pic.hidden=true;
 const fallback=el('h2','mom-fallback','EPIC! MAN CAVE MOMENTS');banner.append(pic,fallback);
 const status=el('p','mom-status','');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const content=el('div','mom-content');content.hidden=true;
 const composer=el('form','mom-compose');composer.id='moments-composer';
 const ch=el('h2',null,'📸 POST A MOMENT');
 const newInput=(tag,name,label,props={})=>{const wrap=el('label','mom-label',label),input=el(tag);input.name=name;Object.assign(input,props);wrap.append(input);return [wrap,input]};
 const [titleWrap,title]=newInput('input','title','TITLE (OPTIONAL)',{maxLength:100,placeholder:'Remember when…'});
 const [storyWrap,story]=newInput('textarea','story','THE STORY',{maxLength:2000,rows:4,placeholder:'What happened?'});
 const [dateWrap,date]=newInput('input','event_day','WHEN DID IT HAPPEN?',{type:'date',min:'1900-01-01',max:dayET(),value:dayET(),required:true});
 const [fileWrap,files]=newInput('input','photos','ADD PHOTOS (UP TO 5 PER POST)',{type:'file',multiple:true,accept:'image/*'});
 const [pixelWrap,pixelAll]=newInput('input','pixelate_all','🕹️ GIVE PHOTOS THE 8-BIT TREATMENT',{type:'checkbox'});pixelWrap.classList.add('mom-pixel-option');
 const note=el('p','mom-note','Share a story, photos, or both. Five distinct posts per day count toward trophies; keep sharing beyond that.');
 const save=el('button','mom-primary','POST MOMENT');save.type='submit';
 const cancelEdit=button('CANCEL EDIT',()=>resetForm());cancelEdit.hidden=true;
 composer.append(ch,titleWrap,storyWrap,dateWrap,fileWrap,pixelWrap,note,save,cancelEdit);
 const heading=el('h2','mom-archive-title','MEMORY ARCHIVE');
 const filters=el('form','mom-filter');
 const [searchWrap,search]=newInput('input','search','SEARCH MEMORIES',{type:'search',maxLength:100,placeholder:'Words, title or player…'});
 const [yearWrap,year]=newInput('select','year','YEAR');year.append(new Option('All years',''));for(let y=Number(dayET().slice(0,4));y>=1900;y--)year.append(new Option(String(y),String(y)));
 const go=el('button','mom-button','SEARCH');go.type='submit';filters.append(searchWrap,yearWrap,go);
 const archive=el('div','mom-archive');archive.id='moments-archive';
 const showAll=button('VIEW ALL MEMORIES',()=>{focusedId=null;void load(true)});showAll.hidden=true;
 const next=button('LOAD MORE MEMORIES',()=>void load(false));next.hidden=true;
 content.append(composer,heading,filters,showAll,archive,next);page.append(bar,banner,status,content);document.body.append(page);
 const discussion=el('dialog','mom-thread');discussion.setAttribute('aria-label','Say Something and Give Props');
 const threadClose=button('✕ CLOSE',()=>{if(!threadBusy)discussion.close();},'mom-close'),threadTitle=el('h2',null,'CONVERSATION'),threadStatus=el('p','mom-status','');
 threadStatus.setAttribute('role','status');
 const choiceBox=el('div','mom-choice-grid'),commentsBox=el('div','mom-comments');
 const commentForm=el('form','mom-comment-form'),message=el('textarea');message.maxLength=160;message.rows=3;message.required=true;message.placeholder='Say something…';message.setAttribute('aria-label','Say something');
 const commentSubmit=el('button','mom-primary','SAY SOMETHING');commentSubmit.type='submit';
 const undo=button('UNDO MY REACTION',()=>void writeThread('undo',{}));
 commentForm.append(message,commentSubmit);discussion.append(threadClose,threadTitle,threadStatus,choiceBox,undo,commentsBox,commentForm);document.body.append(discussion);
 function clearPrivate(keepFeed=false){
  generation++;postEpoch++;threadGeneration++;target=null;focusedId=null;document.querySelectorAll('.mom-viewer').forEach(v=>{if(v.open)v.close();v.remove();});clearURLs();pic.removeAttribute('src');pic.hidden=true;fallback.hidden=false;archive.replaceChildren();content.hidden=true;latestOwner='';
  choiceBox.replaceChildren();commentsBox.replaceChildren();message.value='';if(discussion.open)discussion.close();
  alertsPending=null;hubRefreshQueued=false;
  if(!keepFeed){hubPageCount=1;window.arcadeHubSocialItems=[];window.arcadeHubSocialState={ready:false,more:false,error:false};window.dispatchEvent(new Event('arcade-moments-changed'));}
 }
 function resetForm(){editing=null;draft=null;composer.reset();date.value=dayET();date.max=dayET();files.disabled=false;fileWrap.hidden=false;pixelWrap.hidden=false;ch.textContent='📸 POST A MOMENT';save.textContent='POST MOMENT';cancelEdit.hidden=true;}
 function makeBusy(on){submitting=on;save.disabled=on;close.disabled=on;title.disabled=on;story.disabled=on;date.disabled=on;files.disabled=on||!!editing;pixelAll.disabled=on||!!editing;cancelEdit.disabled=on;}
 async function cleanup(paths){if(paths?.length)try{await storage.remove(paths);}catch{}}
 function current(gen){return gen===generation&&page.open}
 async function show(postId=null){
  if(page.open){if(validPostId(postId)&&!submitting){focusedId=postId;void load(true);}return;}
  clearPrivate(true);resetForm();focusedId=validPostId(postId)?postId:null;status.textContent='Verifying your Player Pass…';page.showModal();
  const gen=generation;
  try{
   const r=await action('status');if(!current(gen))return;latestOwner=r.player;content.hidden=false;status.textContent='';
   void loadHeader(gen);void load(true);void refreshPrivateHub();
  }catch(e){if(current(gen)){content.hidden=true;status.textContent=e.message+' Activate Player Pass in the arcade control panel to continue.';}}
 }
 async function loadHeader(gen){
  try{const h=await action('header');if(!current(gen)||typeof h.image!=='string')return;
   const bytes=Uint8Array.from(atob(h.image),c=>c.charCodeAt(0));pic.src=makeURL(new Blob([bytes],{type:'image/webp'}));pic.hidden=false;fallback.hidden=true;
  }catch{if(current(gen))fallback.hidden=false;}
 }
 page.addEventListener('cancel',e=>{if(submitting)e.preventDefault();});
 page.addEventListener('close',()=>{clearPrivate(true);void refreshPrivateHub();});
 launcher.addEventListener('click',()=>void show());window.arcadeOpenMoments=postId=>void show(postId);
 function edit(item){
  editing=item;draft=null;title.value=item.title;story.value=item.story;date.value=item.event_day;files.value='';files.disabled=true;fileWrap.hidden=true;pixelWrap.hidden=true;ch.textContent='EDIT MOMENT';save.textContent='SAVE CHANGES';cancelEdit.hidden=false;composer.scrollIntoView({block:'start'});
 }
 async function remove(item){
  if(!confirm('Delete this Moment from the archive?'))return;
  const gen=generation;try{const r=await action('delete',{id:item.id});await cleanup(r.photos||[]);if(current(gen)){status.textContent='Moment deleted.';await load(true);void refreshPrivateHub(true);}}
  catch(e){if(current(gen))status.textContent=e.message;}
 }
 function photoCard(item,index,gen,epoch){
  const path=item.photos[index],img=el('img','mom-photo');img.alt='Photo '+(index+1)+' from this Man Cave Moment';img.loading='eager';
  const wrap=el('div','mom-photo-wrap'),visual=el('div','mom-photo-visual','Loading photo…');
  const title=el('div','mom-photo-label','PHOTO '+(index+1));wrap.append(title,visual);
  let pixelated=(item.pixelated_indices||[]).includes(index),retro=null,ready=false,styleBusy=false;
  const toggle=button(pixelated?'↩ RESTORE ORIGINAL':'🕹️ 8-BIT TREATMENT',()=>void changeStyle(),'mom-style-toggle');toggle.hidden=!item.can_edit;toggle.disabled=true;
  const openViewer=()=>{
   if(!current(gen)||!ready)return;
   const viewer=el('dialog','mom-viewer');let copy;
   if(pixelated&&retro){copy=el('canvas','mom-pixel-photo');copy.width=retro.width;copy.height=retro.height;copy.getContext('2d').drawImage(retro,0,0);copy.setAttribute('role','img');copy.setAttribute('aria-label',retro.getAttribute('aria-label'));}
   else{copy=el('img');copy.src=img.src;copy.alt=img.alt;}
   viewer.append(button('✕ CLOSE',()=>viewer.close(),'mom-close'),copy);document.body.append(viewer);viewer.addEventListener('close',()=>viewer.remove(),{once:true});viewer.showModal();
  };
  function display(){
   if(pixelated&&!retro){retro=pixelateMomentPhoto(img);retro.addEventListener('click',openViewer);}
   img.hidden=pixelated;visual.replaceChildren(img);if(pixelated)visual.append(retro);
   toggle.textContent=pixelated?'↩ RESTORE ORIGINAL':'🕹️ 8-BIT TREATMENT';
   toggle.setAttribute('aria-pressed',String(pixelated));
  }
  async function changeStyle(){
   if(!ready||styleBusy||!current(gen))return;styleBusy=true;toggle.disabled=true;const desired=!pixelated;
   try{
    // Generate first; never save a display preference if the browser cannot render it.
    if(desired&&!retro){retro=pixelateMomentPhoto(img);retro.addEventListener('click',openViewer);}
    await action('set_photo_style',{id:item.id,photo_index:index,pixelated:desired});
    if(current(gen)&&epoch===postEpoch){pixelated=desired;display();status.textContent=desired?'8-bit treatment saved.':'Original photo restored.';}
   }catch(e){if(current(gen))status.textContent=e.message;}
   finally{styleBusy=false;toggle.disabled=false;}
  }
  wrap.append(toggle);
  attachThread(wrap,'moment_photo:'+item.id+':'+index,'Photo '+(index+1)+' • '+(item.title||'Epic Man Cave Moment'),item.photo_discussions?.[index]);
  (async()=>{
   try{
    const {data,error}=await storage.download(path);if(error||!data)throw Error('Photo unavailable');
    if(!current(gen)||epoch!==postEpoch||!wrap.isConnected)return;
    // An image must be attached and loaded eagerly before decode; otherwise
    // some mobile browsers defer a detached lazy image indefinitely.
    img.src=makeURL(data);img.hidden=pixelated;visual.replaceChildren(img);await img.decode();
    if(!current(gen)||epoch!==postEpoch||!wrap.isConnected)return;
    ready=true;img.addEventListener('click',openViewer);
    try{display();}catch{img.hidden=false;visual.replaceChildren(img);status.textContent='8-bit display unavailable on this device; original preserved.';}
    toggle.disabled=false;
   }catch{if(current(gen)&&epoch===postEpoch)visual.textContent='Photo temporarily unavailable.';}
  })();
  return wrap;
 }
 function postCard(item,gen,epoch){
  const card=el('article','mom-post');card.dataset.momentId=item.id;
  const meta=el('div','mom-post-meta',item.player+' • '+fmtDate(item.event_day));card.append(meta);
  if(item.title)card.append(el('h3',null,item.title));
  if(item.story)card.append(el('p','mom-story',item.story));
  if(item.photos?.length){const gallery=el('div','mom-photos');for(let i=0;i<item.photos.length;i++)gallery.append(photoCard(item,i,gen,epoch));card.append(gallery);}
  const postDiscussion=el('div','mom-post-discussion');postDiscussion.append(el('div','mom-photo-label','WHOLE POST'));attachThread(postDiscussion,'moment:'+item.id,item.title||'Epic Man Cave Moment',item.discussion);card.append(postDiscussion);
  if(item.can_edit){const controls=el('div','mom-edit-row');controls.append(button('EDIT',()=>edit(item)),button('DELETE',()=>void remove(item)));card.append(controls);}
  return card;
 }
 async function load(reset){
  if(loading&&!reset)return;const gen=generation;if(reset){postEpoch++;for(const img of archive.querySelectorAll('img'))releaseImage(img);archive.replaceChildren();loaded=0;more=true;}
  if(!more||!current(gen))return;const epoch=postEpoch;loading=true;next.disabled=true;
  try{showAll.hidden=!focusedId;const data=await action('list',focusedId?{id:focusedId,offset:0}:{offset:loaded,year:year.value,search:search.value});if(!current(gen)||epoch!==postEpoch)return;
   const items=Array.isArray(data.items)?data.items:[];if(!loaded&&!items.length)archive.append(el('p','mom-note',focusedId?'This Moment is no longer available.':'No moments found. Start making memories!'));
   for(const item of items)archive.append(postCard(item,gen,epoch));loaded+=items.length;more=!focusedId&&items.length===25;next.hidden=!more;if(focusedId&&items.length)archive.firstElementChild?.scrollIntoView({block:'start'});
  }catch(e){if(current(gen)&&epoch===postEpoch)status.textContent=e.message;}
  finally{if(epoch===postEpoch){loading=false;next.disabled=false;}}
 }
 filters.addEventListener('submit',e=>{e.preventDefault();focusedId=null;void load(true);});year.addEventListener('change',()=>{focusedId=null;void load(true)});
 files.addEventListener('change',()=>{if(draft){void cleanup(draft.paths);draft=null;}if(files.files.length>5){status.textContent='Choose up to five photos in one post.';files.value='';}});
 composer.addEventListener('submit',async e=>{
  e.preventDefault();if(submitting)return;const gen=generation;const selected=Array.from(files.files||[]);
  if(!editing&&!title.value.trim()&&!story.value.trim()&&!selected.length){status.textContent='Add a photo or write a story.';return;}
  if(selected.length>5){status.textContent='Choose at most five photos.';return;}
  makeBusy(true);status.textContent='Saving your Moment…';
  try{
   if(editing){await action('edit',{id:editing.id,title:title.value,story:story.value,event_day:date.value});}
   else{
    const {data,error}=await supabase.auth.getUser();const uid=data?.user?.id;if(error||!uid)throw Error('Verify your Player Pass first.');
    if(!draft)draft={id:crypto.randomUUID(),paths:[]};
    for(let i=draft.paths.length;i<selected.length;i++){
     if(!current(gen))throw Error('Player Pass changed.');
     status.textContent='Preparing photo '+(i+1)+' of '+selected.length+'…';
     const blob=await compressMomentPhoto(selected[i]),path=uid+'/'+draft.id+'/'+i+'.jpg';
     const response=await storage.upload(path,blob,{contentType:'image/jpeg',cacheControl:'0',upsert:false});
     if(response.error){
      // A previous ambiguous upload may have succeeded. Only accept an existing
      // object in this same random draft path after verifying an authenticated download.
      const check=await storage.download(path);if(check.error||!check.data)throw Error('Photo upload failed. Try again.');
     }
     draft.paths.push(path);
    }
    if(!current(gen))throw Error('Player Pass changed.');
    await action('post',{id:draft.id,title:title.value,story:story.value,event_day:date.value,photos:draft.paths,pixelate_all:pixelAll.checked});
   }
   if(current(gen)){if(!editing)focusedId=null;resetForm();status.textContent='Moment saved!';await load(true);void refreshPrivateHub(true);window.dispatchEvent(new Event('arcade-moments-trophies-changed'));}
  }catch(e){if(current(gen))status.textContent=e.message;}
  finally{makeBusy(false);}
 });
 function attachThread(card,key,label,preview=null){
  if(!validTarget(key)||card.querySelector(':scope > .mom-thread-actions'))return;
  const row=el('div','mom-thread-actions');
  row.append(button('❤️ GIVE PROPS',()=>void openThread(key,label,true),'mom-props'),button('💬 SAY SOMETHING',()=>void openThread(key,label,false),'mom-say'));
  // Do not trigger a parent trophy-details button on these independent interactions.
  row.addEventListener('click',e=>e.stopPropagation());row.addEventListener('keydown',e=>e.stopPropagation());card.append(row);
  if(isMomentThread(key)&&preview!==false){const area=el('div','mom-thread-preview');area.dataset.threadKey=key;card.append(area);drawPreview(area,key,preview||{});}
 }
 window.arcadeAttachPublicThread=attachThread;
 function drawPreview(area,key,data){
  area.replaceChildren();const totals=el('div','mom-preview-reactions');for(const [id,emoji,label] of choiceFor(key,data)){const n=Number(data.reactions?.[id]||0);if(n>0){const token=el('span',null,emoji+' '+n);token.setAttribute('aria-label',label+': '+n);totals.append(token);}}if(totals.children.length)area.append(totals);
  for(const c of (data.comments||[]).slice(-3)){const line=el('div','mom-preview-comment');line.append(el('strong',null,c.player+' '),el('span',null,c.message));area.append(line);}
  area.hidden=!area.children.length;
 }
 function drawThread(data){
  if(isMomentThread(target))for(const area of document.querySelectorAll('.mom-thread-preview'))if(area.dataset.threadKey===target)drawPreview(area,target,data);
  choiceBox.replaceChildren();for(const [id,emoji,label] of choiceFor(target,data)){const count=Number(data.reactions?.[id]||0),b=button(emoji+' '+label+(count?' '+count:''),()=>void writeThread('react',{reaction:id}));b.setAttribute('aria-pressed',String(data.mine===id));b.disabled=threadBusy;choiceBox.append(b);}
  undo.hidden=!data.mine;commentsBox.replaceChildren();
  if(!data.comments?.length)commentsBox.append(el('p','mom-note','No comments yet.'));
  for(const c of data.comments||[]){const row=el('div','mom-comment');row.append(el('strong',null,c.player),el('time',null,fmtTime(c.date)),el('p',null,c.message));if(c.can_delete)row.append(button('DELETE COMMENT',()=>{if(confirm('Delete this comment?'))void writeThread('delete_comment',{id:c.id});}));commentsBox.append(row);}
 }
 async function openThread(key,label,props){
  if(!validTarget(key))return;target=key;const request=++threadGeneration;threadTitle.textContent='💬 '+String(label||'Conversation').slice(0,100);threadStatus.textContent='Verifying Player Pass…';choiceBox.replaceChildren();commentsBox.replaceChildren();message.value='';undo.hidden=true;commentForm.hidden=true;
  if(!discussion.open)discussion.showModal();
  try{const data=await threadAction('thread',{target:key});if(request!==threadGeneration||!discussion.open)return;threadStatus.textContent='';commentForm.hidden=false;drawThread(data);if(!props)message.focus();}
  catch(e){if(request===threadGeneration)threadStatus.textContent=e.message;}
 }
 async function writeThread(name,payload){
  if(!target||threadBusy)return;const key=target,request=threadGeneration;
  threadBusy=true;commentSubmit.disabled=true;threadClose.disabled=true;threadStatus.textContent='Saving…';
  try{const data=await threadAction(name,{target:key,...payload});if(request!==threadGeneration||!discussion.open)return;threadBusy=false;drawThread(data);threadStatus.textContent=name==='comment'?'Comment posted!':'Saved!';if(name==='comment')message.value='';void refreshPrivateHub(true);window.dispatchEvent(new Event('arcade-moments-trophies-changed'));}
  catch(e){if(request===threadGeneration)threadStatus.textContent=e.message;}
  finally{threadBusy=false;commentSubmit.disabled=false;threadClose.disabled=false;}
 }
 discussion.addEventListener('cancel',e=>{if(threadBusy)e.preventDefault();});
 discussion.addEventListener('close',()=>{threadGeneration++;target=null;choiceBox.replaceChildren();commentsBox.replaceChildren();});
 commentForm.addEventListener('submit',e=>{e.preventDefault();if(message.value.trim())void writeThread('comment',{id:crypto.randomUUID(),message:message.value.trim()});});
 async function refreshPrivateHub(force=false){
  if(alertsPending){if(force)hubRefreshQueued=true;return alertsPending;}
  const gen=generation,previous=window.arcadeHubSocialState||{};
  const promise=(async()=>{try{
   await action('status');if(gen!==generation)return;
   let items=[],more=false;
   for(let page=0;page<hubPageCount;page++){
    const r=await supabase.functions.invoke('arcade-hub-social-feed',{body:{offset:page*100}});
    if(gen!==generation)return;
    if(r.error?.context?.status===403||r.error?.context?.status===401)throw Error('An active Player Pass is required.');
    if(r.error||r.data?.ok!==true||!Array.isArray(r.data.items))throw Error('Social feed unavailable');
    items.push(...r.data.items.filter(x=>typeof x.id==='string'&&typeof x.actor==='string'&&['props','comment','community','moment'].includes(x.kind)&&(validTarget(x.target)||/^score:[1-9]\d*$/.test(x.target))));
    more=r.data.more===true;if(!more)break;
   }
   window.arcadeHubSocialItems=[...new Map(items.map(x=>[x.id,x])).values()];
   window.arcadeHubSocialState={ready:true,more,error:false};
  }catch(e){
   if(gen!==generation)return;
   if(e?.message==='An active Player Pass is required.'){window.arcadeHubSocialItems=[];window.arcadeHubSocialState={ready:false,more:false,error:true};}
   else window.arcadeHubSocialState={ready:previous.ready===true,more:previous.more===true,error:true};
  }
  if(gen===generation)window.dispatchEvent(new Event('arcade-moments-changed'));
  })();
  alertsPending=promise;try{await promise;}finally{if(alertsPending===promise){alertsPending=null;if(hubRefreshQueued){hubRefreshQueued=false;void refreshPrivateHub();}}}
 }
 window.arcadeLoadOlderHubSocial=()=>{if(window.arcadeHubSocialState?.more){hubPageCount++;return refreshPrivateHub(true);}};
 window.arcadeRefreshHubSocial=()=>refreshPrivateHub(true);
 window.addEventListener('arcade-hub-social-changed',()=>void refreshPrivateHub(true));
 window.arcadeOpenActivityThread=(key,label)=>void openThread(key,label,false);
 window.addEventListener('arcade-player-pass-activated',()=>{void refreshPrivateHub();if(validPostId(window.arcadePendingMoment)){const pending=window.arcadePendingMoment;delete window.arcadePendingMoment;void show(pending);}});
 window.addEventListener('arcade-player-pass-verification-failed',()=>{clearPrivate();if(page.open)page.close();});
 supabase.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'){clearPrivate();if(page.open)page.close();}});
 window.addEventListener('arcade-player-pass-verification-started',e=>{if(!e.detail?.sameSession){clearPrivate();if(page.open&&!submitting)page.close();}});
 window.addEventListener('focus',()=>{void refreshPrivateHub();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshPrivateHub();});
 navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.type==='arcade-notification-received')void refreshPrivateHub();});
 setInterval(()=>{if(!document.hidden&&window.__arcadeVerifiedPlayerPass)void refreshPrivateHub();},60000);
 window.dispatchEvent(new Event('arcade-threads-ready'));void refreshPrivateHub();if(validPostId(window.arcadePendingMoment)&&window.__arcadeVerifiedPlayerPass){const pending=window.arcadePendingMoment;delete window.arcadePendingMoment;void show(pending);}
}