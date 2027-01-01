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

// In-device arcade illustration. Original JPEG stays untouched. A curated
// sprite palette, edge-preserving paint clusters, hue-shifted shadows and
// one-pixel ink contours give photos a game-art look instead of RGB pixelation.
const ARCADE_PALETTE=(
 '120e1b 211a2b 323042 47475b 5f6475 818597 a1a6b0 c0c5ca e2e5dc fff5df '+
 '3d3431 5c5149 7b6b5d 9e8974 b9a595 '+
 '291a22 482832 694039 87503e a3654a bb7d58 d9946a eeb086 f5c69d ffe0b5 '+
 '552628 7e3c32 a65039 c77249 e78e59 ffb16e ffce88 ffe1a1 '+
 '371d29 672334 9b293e d13b45 ee514f ff7967 ffa69a '+
 '34251d 59402a 866031 b88c39 e2b33c f6d75b fff19a '+
 '132b29 1d473a 2c6950 438c4d 64b64e 92d35b c4ec81 '+
 '132d3c 1f4a55 246e71 369796 59c8b9 96e6d4 '+
 '181f3d 292e5e 3c478e 4e69c3 5c8fe2 76b9fa a3dcff '+
 '291d43 452a5f 6c3f91 9a54bf cf75e3 edabf6 '+
 '3d203c 79365f a84d80 d76aa2 f69ec0 ffd2db'
).split(' ').map(hex=>[parseInt(hex.slice(0,2),16),parseInt(hex.slice(2,4),16),parseInt(hex.slice(4,6),16)]);
const clampByte=x=>Math.max(0,Math.min(255,x));
const lightness=(r,g,b)=>r*.299+g*.587+b*.114;
const ARCADE_RAMP=ARCADE_PALETTE.map(([r,g,b])=>[r,g,b,lightness(r,g,b)]);

function paintClusters(pixels,w,h){
 let input=new Float32Array(w*h*3);
 for(let i=0;i<w*h;i++)for(let c=0;c<3;c++)input[i*3+c]=pixels[i*4+c];
 // Two compact, color-aware smoothing passes: merge near colors without
 // melting faces, lettering, trophy shapes or contrasting silhouettes.
 for(let pass=0;pass<2;pass++){
  const out=new Float32Array(input.length);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=(y*w+x)*3,r=input[i],g=input[i+1],b=input[i+2];let sr=r*4,sg=g*4,sb=b*4,total=4;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    if((!dx&&!dy)||y+dy<0||y+dy>=h||x+dx<0||x+dx>=w)continue;
    const j=((y+dy)*w+x+dx)*3,delta=Math.abs(input[j]-r)+Math.abs(input[j+1]-g)+Math.abs(input[j+2]-b);
    const weight=Math.max(0,1-delta/100)*(dx&&dy?.65:1);
    sr+=input[j]*weight;sg+=input[j+1]*weight;sb+=input[j+2]*weight;total+=weight;
   }
   out[i]=sr/total;out[i+1]=sg/total;out[i+2]=sb/total;
  }
  input=out;
 }
 return input;
}
function nearestArcadeColor(r,g,b){
 const l=lightness(r,g,b);let best=ARCADE_RAMP[0],distance=Infinity;
 for(const c of ARCADE_RAMP){
  const dr=r-c[0],dg=g-c[1],db=b-c[2],dl=l-c[3];
  const d=.31*dr*dr+.48*dg*dg+.21*db*db+.42*dl*dl;
  if(d<distance){distance=d;best=c;}
 }
 return best;
}
export function pixelateMomentPhoto(source){
 const w=source.naturalWidth||source.width,h=source.naturalHeight||source.height;
 if(!w||!h)throw Error('Photo not loaded yet.');
 // Keep more pixels in group photographs than a single-person portrait, while
 // still drawing a visibly discrete sprite grid with no interpolated upscaling.
 const extent=w/h>1.22?256:208,scale=Math.min(1,extent/Math.max(w,h)),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
 const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});if(!ctx)throw Error('8-bit display unavailable.');
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(source,0,0,canvas.width,canvas.height);
 const img=ctx.getImageData(0,0,canvas.width,canvas.height),pixels=img.data,cw=canvas.width,ch=canvas.height;
 const painted=paintClusters(pixels,cw,ch),luma=new Float32Array(cw*ch);
 for(let p=0;p<luma.length;p++)luma[p]=lightness(painted[p*3],painted[p*3+1],painted[p*3+2]);
 const bayer=[-1.5,.5,1.5,-.5];
 for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
  const p=y*cw+x,i=p*3,base=luma[p],r0=painted[i],g0=painted[i+1],b0=painted[i+2];
  let gradient=0,brighter=0,chromatic=0;
  for(const q of [x>0?p-1:p,x<cw-1?p+1:p,y>0?p-cw:p,y<ch-1?p+cw:p]){
   const delta=luma[q]-base;gradient=Math.max(gradient,Math.abs(delta));brighter=Math.max(brighter,delta);
   if(delta>8)chromatic=Math.max(chromatic,Math.abs(r0-painted[q*3])+Math.abs(g0-painted[q*3+1])+Math.abs(b0-painted[q*3+2]));
  }
  // Contrast and saturation mimic hand-colored arcade tiles. Cool shadows and
  // warm highlights are subtle enough to keep people recognizable.
  const tone=clampByte((base-128)*1.12+136+12*Math.max(0,1-base/150)*Math.min(1,base/32)),sat=r0>g0*1.07&&g0>b0*1.04?1.20:1.39;
  const shade=Math.max(0,1-base/112),shine=Math.max(0,(base-155)/100);
  let r=tone+(r0-base)*sat+6*shine-5*shade,
      g=tone+(g0-base)*sat+2*shine-3*shade,
      b=tone+(b0-base)*sat-4*shine+10*shade;
  // Ink only the darker side of strong edges. This adds sprite-like contours
  // without drawing a black grid over every facial feature or flat surface.
  if(brighter>43&&base<176){
   const ink=Math.min(.45,(brighter-40)/135+(chromatic>150?.07:0));
   r=r*(1-ink)+18*ink;g=g*(1-ink)+14*ink;b=b*(1-ink)+27*ink;
  }
  // Very light 2×2 stippling in smooth areas, not large noisy pixel blocks.
  const d=gradient<13?bayer[(y%2)*2+x%2]*2:0;
  const c=nearestArcadeColor(clampByte(r+d),clampByte(g+d),clampByte(b+d));
  pixels[p*4]=c[0];pixels[p*4+1]=c[1];pixels[p*4+2]=c[2];
 }
 ctx.putImageData(img,0,0);canvas.className='mom-photo mom-pixel-photo';canvas.setAttribute('role','img');canvas.setAttribute('aria-label','8-bit arcade art version of the Man Cave photo');return canvas;
}
// Read-only idle gallery. Only the existing authenticated archive and private
// storage reader are used. No public URLs, persistent photos, or award writes.
export function mountMomentsAttract({supabase}){
 const overlay=document.getElementById('arcade-attract'),stage=document.querySelector('[data-attract-stage="moments"]');
 if(!overlay||!stage||!supabase||window.arcadeMomentsAttract)return;
 const body=stage.querySelector('.attract-moment-body'),media=stage.querySelector('.attract-moment-media'),title=stage.querySelector('.attract-moment-title'),story=stage.querySelector('.attract-moment-story'),meta=stage.querySelector('.attract-moment-meta');
 if(!body||!media||!title||!story||!meta)return;
 const storage=supabase.storage.from(BUCKET),urls=new Set();
 const FRESH_MS=45000,RETRY_MS=60000;
 let epoch=0,pending=null,prepared=null,visible=null,cursor=0,round=0,retryAt=0;
 const identity=()=>window.__arcadeVerifiedPlayerPass?.player||'';
 const eligible=()=>!overlay.hidden&&!document.hidden&&!!identity();
 const current=(ticket,player)=>ticket===epoch&&eligible()&&identity()===player;
 function revoke(url){if(url&&urls.delete(url))URL.revokeObjectURL(url);}
 function release(entry){if(!entry)return;if(entry.node?.tagName==='IMG')entry.node.removeAttribute('src');revoke(entry.url);}
 function leave(){release(visible);visible=null;media.replaceChildren();media.hidden=true;title.textContent='';title.hidden=true;story.textContent='';story.hidden=true;meta.textContent='';delete body.dataset.hasPhoto;delete body.dataset.hasCopy;}
 function clear(resetCursor=false){epoch++;pending=null;release(prepared);prepared=null;leave();for(const u of urls)URL.revokeObjectURL(u);urls.clear();retryAt=0;if(resetCursor){cursor=0;round=0;}}
 function invalidate(resetCursor=false){clear(resetCursor);window.dispatchEvent(new Event('arcade-attract-moments-cleared'));}
 function clip(value,limit){const s=typeof value==='string'?value.replace(/\s+/g,' ').trim():'';if(s.length<=limit)return s;const part=s.slice(0,limit-1);const last=part.lastIndexOf(' ');return (last>limit*.72?part.slice(0,last):part)+'…';}
 async function readPage(offset){const {data,error}=await supabase.rpc('arcade_moments_action',{p_action:'list',p_payload:{offset,recent:true}});if(error||data?.ok!==true||!Array.isArray(data.items))throw Error('Archive unavailable');return data;}
 function prepare(){
  if(!eligible()||pending||Date.now()<retryAt)return pending;
  const player=identity();
  if(prepared&&prepared.player===player&&Date.now()-prepared.at<FRESH_MS)return;
  release(prepared);prepared=null;const ticket=epoch;
  const work=(async()=>{
   let url=null,photo=null;
   try{
    let offset=cursor,turn=round,data=await readPage(offset);
    if(!current(ticket,player)||data.player!==player)return;
    if(!data.items.length&&offset>0){offset=0;turn++;data=await readPage(0);}
    if(!current(ticket,player)||data.player!==player)return;
    const index=data.items.findIndex(x=>validPostId(x?.id)&&typeof x.player==='string');
    if(index<0){retryAt=Date.now()+RETRY_MS;return;}
    const item=data.items[index],at=Date.now(),nextOffset=offset+index+1;
    const next=data.items.length===index+1?{cursor:0,round:turn+1}:{cursor:nextOffset,round:turn};
    const paths=Array.isArray(item.photos)?item.photos.filter(x=>typeof x==='string'&&x.length>0):[];
    if(paths.length){
     const photoIndex=(turn+offset+index)%paths.length,path=paths[photoIndex];
     try{
      const {data:blob,error}=await storage.download(path);
      if(!current(ticket,player))return;
      if(error||!blob)throw Error('Photo unavailable');
      url=URL.createObjectURL(blob);urls.add(url);
      const image=new Image();photo=image;image.alt='Man Cave memory photo';image.src=url;await image.decode();
      if(!current(ticket,player)){image.removeAttribute('src');revoke(url);return;}
      if(Array.isArray(item.pixelated_indices)&&item.pixelated_indices.includes(photoIndex)){
       try{photo=pixelateMomentPhoto(image);image.removeAttribute('src');revoke(url);url=null;}catch{photo=image;}
      }
     }catch{if(photo?.tagName==='IMG')photo.removeAttribute('src');photo=null;revoke(url);url=null;}
    }
    if(!current(ticket,player)){revoke(url);return;}
    const headline=clip(item.title,100),copy=clip(item.story,photo?220:420);
    if(!photo&&!headline&&!copy){cursor=next.cursor;round=next.round;retryAt=Date.now()+RETRY_MS;return;}
    prepared={player,at,node:photo,url,headline,copy,credit:[item.player,fmtDate(item.event_day)].filter(Boolean).join(' • '),next};
   }catch{revoke(url);if(current(ticket,player))retryAt=Date.now()+RETRY_MS;}
  })();pending=work;void work.finally(()=>{if(pending===work)pending=null;});return work;
 }
 function render(){
  if(!eligible()||!prepared||prepared.player!==identity()||Date.now()-prepared.at>=FRESH_MS)return false;
  leave();visible=prepared;prepared=null;cursor=visible.next.cursor;round=visible.next.round;
  meta.textContent=visible.credit;title.textContent=visible.headline;title.hidden=!visible.headline;story.textContent=visible.copy;story.hidden=!visible.copy;
  body.dataset.hasPhoto=String(!!visible.node);body.dataset.hasCopy=String(!!(visible.headline||visible.copy));
  if(visible.node){media.replaceChildren(visible.node);media.hidden=false;}return true;
 }
 window.arcadeMomentsAttract=Object.freeze({prepare,render,leave,clear:()=>clear(false)});
 window.addEventListener('arcade-player-pass-verification-started',e=>invalidate(!e.detail?.sameSession));
 window.addEventListener('arcade-player-pass-verification-failed',()=>invalidate(true));
 window.addEventListener('arcade-player-pass-activated',()=>{if(eligible()&&overlay.dataset.attractMode==='duel')void prepare();});
 supabase.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')invalidate(true);});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear(false);});
 window.addEventListener('pagehide',()=>clear(false));
}
export function mountArcadeMoments({supabase}){
 const launcher=document.getElementById('arcade-moments-open');if(!launcher||!supabase||launcher.dataset.mounted)return;
 launcher.dataset.mounted='true';mountMomentsAttract({supabase});
 let generation=0,postEpoch=0,privateURLS=new Set(),loaded=0,more=true,loading=false,editing=null,draft=null,submitting=false,postsPending=false,latestOwner='',target=null,threadBusy=false,threadGeneration=0,alertsPending=null,focusedId=null,hubPageCount=1,hubRefreshQueued=false;
 const storage=supabase.storage.from(BUCKET);
 let replyDraft=null,replyPreviewURL=null,replyViewer=null,threadPhotoEpoch=0;
 const threadPhotoURLs=new Set();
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
 const composer=el('form','mom-compose');composer.id='moments-composer';composer.hidden=true;
 const composerToggle=button('📸 POST A MOMENT',()=>setComposerOpen(composer.hidden),'mom-button mom-disclosure mom-compose-toggle');
 composerToggle.setAttribute('aria-controls',composer.id);composerToggle.setAttribute('aria-expanded','false');
 function setComposerOpen(open){composer.hidden=!open;composerToggle.setAttribute('aria-expanded',String(open));}
 const newInput=(tag,name,label,props={})=>{const wrap=el('label','mom-label',label),input=el(tag);input.name=name;Object.assign(input,props);wrap.append(input);return [wrap,input]};
 const [titleWrap,title]=newInput('input','title','TITLE (OPTIONAL)',{maxLength:100,placeholder:'Remember when…'});
 const [storyWrap,story]=newInput('textarea','story','THE STORY',{maxLength:2000,rows:4,placeholder:'What happened?'});
 const [dateWrap,date]=newInput('input','event_day','WHEN DID IT HAPPEN?',{type:'date',min:'1900-01-01',max:dayET(),value:dayET(),required:true});
 const [fileWrap,files]=newInput('input','photos','ADD PHOTOS (UP TO 5 PER POST)',{type:'file',multiple:true,accept:'image/*'});
 const [pixelWrap,pixelAll]=newInput('input','pixelate_all','🕹️ SHOW 8-BIT ART BY DEFAULT',{type:'checkbox'});pixelWrap.classList.add('mom-pixel-option');
 const note=el('p','mom-note','Share a story, photos, or both. Five distinct posts per day count toward trophies; keep sharing beyond that.');
 const save=el('button','mom-primary','POST MOMENT');save.type='submit';
 const cancelEdit=button('CANCEL EDIT',()=>{resetForm();composerToggle.focus()});cancelEdit.hidden=true;
 composer.append(titleWrap,storyWrap,dateWrap,fileWrap,pixelWrap,note,save,cancelEdit);
 const filters=el('form','mom-filter');filters.id='moments-archive-filters';filters.hidden=true;
 const archiveToggle=button('🔍 MEMORY ARCHIVE',()=>setArchiveOpen(filters.hidden),'mom-button mom-disclosure mom-archive-toggle');
 archiveToggle.setAttribute('aria-controls',filters.id);archiveToggle.setAttribute('aria-expanded','false');
 function setArchiveOpen(open){filters.hidden=!open;archiveToggle.setAttribute('aria-expanded',String(open));}
 const [searchWrap,search]=newInput('input','search','SEARCH MEMORIES',{type:'search',maxLength:100,placeholder:'Words, title or player…'});
 const [yearWrap,year]=newInput('select','year','YEAR');year.append(new Option('All years',''));for(let y=Number(dayET().slice(0,4));y>=1900;y--)year.append(new Option(String(y),String(y)));
 const go=el('button','mom-button','SEARCH');go.type='submit';filters.append(searchWrap,yearWrap,go);
 const archive=el('div','mom-archive');archive.id='moments-archive';
 const showAll=button('VIEW ALL MEMORIES',()=>{focusedId=null;filters.reset();setArchiveOpen(false);void load(true)},'mom-button mom-view-all');
 const archiveControls=el('div','mom-archive-controls');archiveControls.append(archiveToggle,showAll);
 const next=button('LOAD MORE MEMORIES',()=>void load(false));next.hidden=true;
 content.append(composerToggle,composer,archiveControls,filters,archive,next);page.append(bar,banner,status,content);document.body.append(page);
 const reactorsDialog=el('dialog','mom-reactors-dialog');reactorsDialog.setAttribute('aria-label','Who reacted');
 const reactorsClose=button('✕ CLOSE',()=>reactorsDialog.close(),'mom-close');
 const reactorsTitle=el('h2',null,'REACTIONS'),reactorsContext=el('p','mom-reactors-context'),reactorsStatus=el('p','mom-status');reactorsStatus.setAttribute('role','status');
 const reactorsTabs=el('div','mom-reactors-tabs'),reactorsList=el('div','mom-reactors-list');
 reactorsDialog.append(reactorsClose,reactorsTitle,reactorsContext,reactorsStatus,reactorsTabs,reactorsList);document.body.append(reactorsDialog);
 let reactorsGeneration=0,reactorRows=[],reactorKey='',reactorFilter='all';
 function clearReactors(){reactorsGeneration++;reactorRows=[];reactorKey='';reactorFilter='all';reactorsContext.textContent='';reactorsStatus.textContent='';reactorsTabs.replaceChildren();reactorsList.replaceChildren();}
 reactorsDialog.addEventListener('close',clearReactors);
 const discussion=el('dialog','mom-thread');discussion.setAttribute('aria-label','Say Something and Give Props');
 const threadClose=button('✕ CLOSE',()=>{if(!threadBusy)discussion.close();},'mom-close'),threadTitle=el('h2',null,'CONVERSATION'),threadStatus=el('p','mom-status','');
 threadStatus.setAttribute('role','status');
 const choiceBox=el('div','mom-choice-grid'),commentsBox=el('div','mom-comments');
 const commentForm=el('form','mom-comment-form'),message=el('textarea');message.maxLength=160;message.rows=3;message.required=true;message.placeholder='Say something…';message.setAttribute('aria-label','Say something');
 const [replyFileWrap,replyFile]=newInput('input','reply_photo','📷 ADD A PHOTO (OPTIONAL)',{type:'file',accept:'image/*'});
 replyFileWrap.classList.add('mom-reply-file');replyFileWrap.hidden=true;
 const replyPreview=el('div','mom-reply-draft');replyPreview.hidden=true;
 const replyPreviewImg=el('img');replyPreviewImg.alt='Selected photo reply preview';
 const replyRemove=button('REMOVE PHOTO',()=>resetReply(true),'mom-button');replyPreview.append(replyPreviewImg,replyRemove);
 const commentSubmit=el('button','mom-primary','SAY SOMETHING');commentSubmit.type='submit';
 const undo=button('UNDO MY REACTION',()=>void writeThread('undo',{}));
 commentForm.append(message,replyFileWrap,replyPreview,commentSubmit);discussion.append(threadClose,threadTitle,threadStatus,choiceBox,undo,commentsBox,commentForm);document.body.append(discussion);
 function resetReply(abandon=false){
  const abandoned=replyDraft;replyDraft=null;replyFile.value='';replyPreview.hidden=true;
  if(replyPreviewURL){URL.revokeObjectURL(replyPreviewURL);replyPreviewURL=null;}replyPreviewImg.removeAttribute('src');
  if(abandon&&abandoned?.path)void cleanup([abandoned.path]); // Storage refuses to remove a committed active reply.
 }
 function clearThreadMedia(){
  threadPhotoEpoch++;
  if(replyViewer){if(replyViewer.open)replyViewer.close();replyViewer.remove();replyViewer=null;}
  for(const url of threadPhotoURLs){URL.revokeObjectURL(url);privateURLS.delete(url);}
  threadPhotoURLs.clear();
 }
 replyFile.addEventListener('change',()=>{
  const file=replyFile.files?.[0],old=replyDraft;replyDraft=null;
  if(old?.path)void cleanup([old.path]);
  if(replyPreviewURL){URL.revokeObjectURL(replyPreviewURL);replyPreviewURL=null;}
  replyPreviewImg.removeAttribute('src');replyPreview.hidden=true;
  if(!file)return;
  if(!file.type.startsWith('image/')||file.size>25*1024*1024){replyFile.value='';threadStatus.textContent='Select an image under 25 MB.';return;}
  replyDraft={id:crypto.randomUUID(),file,path:null,uploaded:false};
  replyPreviewURL=URL.createObjectURL(file);replyPreviewImg.src=replyPreviewURL;replyPreview.hidden=false;threadStatus.textContent='';
 });
 function clearPrivate(keepFeed=false){
  generation++;postEpoch++;threadGeneration++;target=null;focusedId=null;threadBusy=false;resetReply(false);clearThreadMedia();if(reactorsDialog.open)reactorsDialog.close();clearReactors();document.querySelectorAll('.mom-viewer').forEach(v=>{if(v.open)v.close();v.remove();});clearURLs();pic.removeAttribute('src');pic.hidden=true;fallback.hidden=false;archive.replaceChildren();content.hidden=true;latestOwner='';
  choiceBox.replaceChildren();commentsBox.replaceChildren();message.value='';if(discussion.open)discussion.close();
  alertsPending=null;hubRefreshQueued=false;
  if(!keepFeed){hubPageCount=1;window.arcadeHubSocialItems=[];window.arcadeHubSocialState={ready:false,more:false,error:false};window.dispatchEvent(new Event('arcade-moments-changed'));}
 }
 function resetForm(){editing=null;draft=null;composer.reset();date.value=dayET();date.max=dayET();files.disabled=false;fileWrap.hidden=false;pixelWrap.hidden=false;composerToggle.textContent='📸 POST A MOMENT';save.textContent='POST MOMENT';cancelEdit.hidden=true;setComposerOpen(false);}
 function makeBusy(on){submitting=on;save.disabled=on;close.disabled=on;composerToggle.disabled=on;title.disabled=on;story.disabled=on;date.disabled=on;files.disabled=on||!!editing;pixelAll.disabled=on||!!editing;cancelEdit.disabled=on;}
 async function cleanup(paths){if(paths?.length)try{await storage.remove(paths);}catch{}}
 function current(gen){return gen===generation&&page.open}
 async function show(postId=null){
  if(page.open){if(validPostId(postId)&&!submitting){focusedId=postId;void load(true);}return;}
  clearPrivate(true);resetForm();filters.reset();setArchiveOpen(false);focusedId=validPostId(postId)?postId:null;status.textContent='Verifying your Player Pass…';page.showModal();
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
  editing=item;draft=null;title.value=item.title;story.value=item.story;date.value=item.event_day;files.value='';files.disabled=true;fileWrap.hidden=true;pixelWrap.hidden=true;composerToggle.textContent='✏️ EDIT MOMENT';save.textContent='SAVE CHANGES';cancelEdit.hidden=false;setComposerOpen(true);composerToggle.scrollIntoView({block:'start'});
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
  // The saved default belongs to the post. A viewer's display selection is
  // local to this card/dialog, never a write to the post or storage bucket.
  let savedRetro=(item.pixelated_indices||[]).includes(index),viewRetro=savedRetro,retro=null,ready=false,styleBusy=false,viewer=null,viewerVisual=null,viewerToggle=null;
  const viewButton=button('🕹️ VIEW 8-BIT ART',()=>changeView(),'mom-view-toggle');viewButton.disabled=true;
  const saveButton=button('MAKE 8-BIT DEFAULT',()=>void changeDefault(),'mom-style-toggle');saveButton.hidden=!item.can_edit;saveButton.disabled=true;
  const controls=el('div','mom-photo-mode-controls');controls.append(viewButton,saveButton);
  const alive=()=>current(gen)&&epoch===postEpoch&&wrap.isConnected;
  function openWithKeyboard(node){
   node.tabIndex=0;node.addEventListener('click',openViewer);
   node.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openViewer();}});
  }
  function ensureRetro(){
   if(!retro){retro=pixelateMomentPhoto(img);openWithKeyboard(retro);}
   return retro;
  }
  function setLabels(){
   const label=viewRetro?'🖼️ VIEW ORIGINAL':'🕹️ VIEW 8-BIT ART';
   viewButton.textContent=label;
   if(viewerToggle)viewerToggle.textContent=label;
   saveButton.textContent=savedRetro?'MAKE ORIGINAL DEFAULT':'MAKE 8-BIT DEFAULT';
   saveButton.title=savedRetro?'Set the original as the default for everyone':'Set the arcade art as the default for everyone';
  }
  function updateViewer(){
   if(!viewer?.open||!viewerVisual)return;
   let copy;
   if(viewRetro&&retro){copy=el('canvas','mom-pixel-photo');copy.width=retro.width;copy.height=retro.height;copy.getContext('2d').drawImage(retro,0,0);copy.setAttribute('role','img');copy.setAttribute('aria-label',retro.getAttribute('aria-label'));}
   else{copy=el('img');copy.src=img.src;copy.alt=img.alt;}
   viewerVisual.replaceChildren(copy);
  }
  function display(){
   if(viewRetro)ensureRetro();
   // Keep the decoded original attached and hidden so reset/session cleanup
   // can revoke its Blob URL even while the arcade artwork is visible.
   img.hidden=viewRetro;if(retro)retro.hidden=!viewRetro;
   visual.replaceChildren(img,...(retro?[retro]:[]));
   setLabels();updateViewer();
  }
  function changeView(){
   if(!ready||!alive())return;
   const wanted=!viewRetro;
   try{if(wanted)ensureRetro();viewRetro=wanted;display();}
   catch{viewRetro=false;display();status.textContent='8-bit art unavailable on this device; original preserved.';}
  }
  function openViewer(){
   if(!alive()||!ready||viewer?.open)return;
   viewer=el('dialog','mom-viewer');viewer.setAttribute('aria-label','Man Cave photo viewer');
   const toolbar=el('div','mom-viewer-toolbar');
   viewerToggle=button('',changeView,'mom-view-toggle');toolbar.append(viewerToggle,button('✕ CLOSE',()=>viewer?.close(),'mom-close'));
   viewerVisual=el('div','mom-viewer-visual');viewer.append(toolbar,viewerVisual);document.body.append(viewer);
   const opened=viewer;
   opened.addEventListener('close',()=>{opened.remove();if(viewer===opened){viewer=viewerVisual=viewerToggle=null;}},{once:true});
   opened.showModal();setLabels();updateViewer();
  }
  async function changeDefault(){
   if(!item.can_edit||!ready||styleBusy||!alive())return;styleBusy=true;saveButton.disabled=true;const desired=!savedRetro;
   try{
    if(desired)ensureRetro();
    // Only the owner/admin action writes a default. Viewing either mode does
    // not call this RPC or upload/replace the source photo.
    await action('set_photo_style',{id:item.id,photo_index:index,pixelated:desired});
    if(alive()){savedRetro=desired;viewRetro=desired;display();status.textContent=desired?'8-bit art is now the default.':'Original photo is now the default.';}
   }catch(e){if(alive())status.textContent=e.message;}
   finally{styleBusy=false;if(alive())saveButton.disabled=false;}
  }
  setLabels();wrap.append(controls);
  attachThread(wrap,'moment_photo:'+item.id+':'+index,'Photo '+(index+1)+' • '+(item.title||'Epic Man Cave Moment'),item.photo_discussions?.[index]);
  (async()=>{
   try{
    const {data,error}=await storage.download(path);if(error||!data)throw Error('Photo unavailable');
    if(!alive())return;
    // Decode the original once, then derive the alternate display on demand.
    img.src=makeURL(data);visual.replaceChildren(img);await img.decode();
    if(!alive())return;
    ready=true;openWithKeyboard(img);
    try{display();}catch{viewRetro=false;display();status.textContent='8-bit art unavailable on this device; original preserved.';}
    viewButton.disabled=false;saveButton.disabled=!item.can_edit;
   }catch{if(alive())visual.textContent='Photo temporarily unavailable.';}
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
  if(loading&&!reset)return;const gen=generation;if(reset){if(reactorsDialog.open)reactorsDialog.close();postEpoch++;document.querySelectorAll('.mom-viewer').forEach(v=>{if(v.open)v.close();v.remove();});for(const img of archive.querySelectorAll('img'))releaseImage(img);archive.replaceChildren();loaded=0;more=true;}
  if(!more||!current(gen))return;const epoch=postEpoch;loading=true;next.disabled=true;
  try{const data=await action('list',focusedId?{id:focusedId,offset:0}:{offset:loaded,year:year.value,search:search.value});if(!current(gen)||epoch!==postEpoch)return;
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
  if(isMomentThread(key)&&preview!==false){const area=el('div','mom-thread-preview');area.dataset.threadKey=key;area.dataset.threadLabel=label;card.append(area);drawPreview(area,key,preview||{});}
 }
 window.arcadeAttachPublicThread=attachThread;
 function drawPreview(area,key,data){
  area.replaceChildren();const totals=buildReactionChips(area,key,data);if(totals.children.length)area.append(totals);
  for(const c of (data.comments||[]).slice(-3)){const line=el('div','mom-preview-comment');
   line.append(el('strong',null,c.player+' '),el('span',null,c.message));
   if(c.has_photo===true||typeof c.photo_path==='string'){
    const showPhoto=button('📷 VIEW PHOTO',e=>{e.stopPropagation();void openThread(key,area.dataset.threadLabel,false);},'mom-preview-photo');line.append(showPhoto);
   }
   area.append(line);
  }
  area.hidden=!area.children.length;
 }
 function buildReactionChips(area,key,data){
  const totals=el('div','mom-preview-reactions');
  for(const [id,emoji,label] of choiceFor(key,data)){
   const n=Number(data.reactions?.[id]||0);if(!Number.isFinite(n)||n<=0)continue;
   const token=button(emoji+' '+n,e=>{e.stopPropagation();void openReactors(key,area.dataset.threadLabel,id);},'mom-reaction-chip');
   token.title='See who reacted: '+label;token.setAttribute('aria-label',label+': '+n+' — see who reacted');token.setAttribute('aria-haspopup','dialog');totals.append(token);
  }
  return totals;
 }
 function reactionCounts(rows){const counts=Object.create(null);for(const r of rows)counts[r.reaction]=(counts[r.reaction]||0)+1;return counts;}
 function renderReactors(){
  const counts=reactionCounts(reactorRows),choices=choiceFor(reactorKey,{reactions:counts});
  if(reactorFilter!=='all'&&!counts[reactorFilter])reactorFilter='all';
  reactorsTabs.replaceChildren();reactorsList.replaceChildren();
  if(!reactorRows.length){reactorsList.append(el('p','mom-note','No reactions yet.'));return;}
  const options=[['all','All '+reactorRows.length],...choices.filter(([id])=>counts[id]>0).map(([id,emoji])=>[id,emoji+' '+counts[id]])];
  for(const [id,label] of options){const tab=button(label,()=>{reactorFilter=id;renderReactors();reactorsTabs.querySelector('[aria-pressed="true"]')?.focus();},'mom-button');tab.setAttribute('aria-pressed',String(reactorFilter===id));tab.setAttribute('aria-label',id==='all'?'All '+reactorRows.length+' reactions':choices.find(c=>c[0]===id)[2]+': '+counts[id]);reactorsTabs.append(tab);}
  for(const row of reactorRows){if(reactorFilter!=='all'&&row.reaction!==reactorFilter)continue;const choice=choices.find(c=>c[0]===row.reaction);if(!choice)continue;const line=el('div','mom-reactor-row');line.append(el('strong',null,row.player),el('span','mom-reactor-emoji',choice[1]+' '+choice[2]));reactorsList.append(line);}
 }
 async function openReactors(key,label,selected){
  if(!validTarget(key)||!isMomentThread(key)||!page.open)return;
  clearReactors();const request=reactorsGeneration;reactorKey=key;reactorFilter=selected||'all';reactorsContext.textContent=String(label||'Moment').slice(0,150);reactorsStatus.textContent='Loading reactions…';
  if(!reactorsDialog.open)reactorsDialog.showModal();
  try{
   const {data,error}=await supabase.rpc('arcade_moment_reaction_details',{p_target:key});
   if(request!==reactorsGeneration||!reactorsDialog.open||!page.open)return;
   if(error||data?.ok!==true||!Array.isArray(data.reactors))throw Error(error?.code==='42501'?'An active Player Pass and available Moment are required.':'Reactions could not be loaded. Please try again.');
   const allowed=new Set([...MOMENT_CHOICES,...CHOICES].map(c=>c[0]));
   reactorRows=data.reactors.filter(r=>typeof r?.player==='string'&&r.player.length>0&&allowed.has(r.reaction));reactorsStatus.textContent='';renderReactors();
   // Refresh the visible chips from the same current identities, without changing reactions or comments.
   for(const area of document.querySelectorAll('.mom-thread-preview'))if(area.dataset.threadKey===key){
    const old=area.querySelector('.mom-preview-reactions'),totals=buildReactionChips(area,key,{reactions:reactionCounts(reactorRows)});
    if(old){if(totals.children.length)old.replaceWith(totals);else old.remove();}else if(totals.children.length)area.prepend(totals);
    area.hidden=!area.children.length;
   }
  }catch(e){if(request===reactorsGeneration&&reactorsDialog.open)reactorsStatus.textContent=e.message||'Reactions unavailable.';}
 }
 function replyPhoto(c,request,epoch){
  const wrap=el('div','mom-reply-photo'),img=el('img','mom-photo');img.alt='Photo reply by '+c.player;
  const view=button('Loading photo…',openPhoto,'mom-reply-image-button');view.disabled=true;wrap.append(view);
  const alive=()=>request===threadGeneration&&epoch===threadPhotoEpoch&&discussion.open&&wrap.isConnected;
  function openPhoto(){
   if(!alive()||view.disabled||replyViewer?.open)return;
   const viewer=el('dialog','mom-viewer');viewer.setAttribute('aria-label','Photo reply viewer');replyViewer=viewer;
   const toolbar=el('div','mom-viewer-toolbar'),visual=el('div','mom-viewer-visual');let retro=false;
   const toggle=button('🕹️ VIEW 8-BIT ART',()=>{retro=!retro;render();},'mom-view-toggle');
   toolbar.append(toggle,button('✕ CLOSE',()=>viewer.close(),'mom-close'));viewer.append(toolbar,visual);document.body.append(viewer);
   function render(){
    try{if(retro){visual.replaceChildren(pixelateMomentPhoto(img));toggle.textContent='🖼️ VIEW ORIGINAL';return;}}catch{retro=false;}
    const copy=el('img');copy.src=img.src;copy.alt=img.alt;visual.replaceChildren(copy);toggle.textContent='🕹️ VIEW 8-BIT ART';
   }
   viewer.addEventListener('close',()=>{viewer.remove();if(replyViewer===viewer)replyViewer=null;},{once:true});viewer.showModal();render();
  }
  (async()=>{
   try{
    const path=c.photo_path;
    if(!validPostId(c.id)||typeof path!=='string'||!validPostId(path.split('/')[0])||path!==path.split('/')[0]+'/replies/'+c.id+'.jpg')throw Error('Invalid photo');
    const {data,error}=await storage.download(path);if(error||!data)throw Error('Photo unavailable');if(!alive())return;
    const url=makeURL(data);threadPhotoURLs.add(url);img.src=url;await img.decode();if(!alive())return;
    view.replaceChildren(img);view.setAttribute('aria-label','Open photo reply by '+c.player);view.disabled=false;
   }catch{if(alive())view.textContent='Photo temporarily unavailable.';}
  })();
  return wrap;
 }
 function drawThread(data){
  clearThreadMedia();
  if(isMomentThread(target))for(const area of document.querySelectorAll('.mom-thread-preview'))if(area.dataset.threadKey===target)drawPreview(area,target,data);
  choiceBox.replaceChildren();for(const [id,emoji,label] of choiceFor(target,data)){const count=Number(data.reactions?.[id]||0),b=button(emoji+' '+label+(count?' '+count:''),()=>void writeThread('react',{reaction:id}));b.setAttribute('aria-pressed',String(data.mine===id));b.disabled=threadBusy;choiceBox.append(b);}
  undo.hidden=!data.mine;commentsBox.replaceChildren();
  if(!data.comments?.length)commentsBox.append(el('p','mom-note','No comments yet.'));
  for(const c of data.comments||[]){const row=el('div','mom-comment');row.append(el('strong',null,c.player),el('time',null,fmtTime(c.date)),el('p',null,c.message));
   if(isMomentThread(target)&&typeof c.photo_path==='string')row.append(replyPhoto(c,threadGeneration,threadPhotoEpoch));
   if(c.can_delete)row.append(button('DELETE COMMENT',()=>{if(confirm('Delete this comment?'))void writeThread('delete_comment',{id:c.id});}));commentsBox.append(row);
  }
 }
 async function openThread(key,label,props){
  if(!validTarget(key)||threadBusy)return;resetReply(true);clearThreadMedia();target=key;const request=++threadGeneration;replyFileWrap.hidden=!isMomentThread(key);message.required=!isMomentThread(key);threadTitle.textContent='💬 '+String(label||'Conversation').slice(0,100);threadStatus.textContent='Verifying Player Pass…';choiceBox.replaceChildren();commentsBox.replaceChildren();message.value='';undo.hidden=true;commentForm.hidden=true;
  if(!discussion.open)discussion.showModal();
  try{const data=await threadAction('thread',{target:key});if(request!==threadGeneration||!discussion.open)return;threadStatus.textContent='';commentForm.hidden=false;drawThread(data);if(!props)message.focus();}
  catch(e){if(request===threadGeneration)threadStatus.textContent=e.message;}
 }
 async function writeThread(name,payload){
  if(!target||threadBusy)return;const key=target,request=threadGeneration;
  const alive=()=>request===threadGeneration&&discussion.open&&target===key;
  const draft=name==='comment'&&isMomentThread(key)?replyDraft:null;
  threadBusy=true;commentSubmit.disabled=true;threadClose.disabled=true;replyFile.disabled=true;replyRemove.disabled=true;message.disabled=true;threadStatus.textContent='Saving…';
  try{
   if(draft){
    const {data,error}=await supabase.auth.getUser(),uid=data?.user?.id;
    if(error||!validPostId(uid)||!alive())throw Error('Verify your Player Pass first.');
    if(!draft.uploaded){
     threadStatus.textContent='Preparing your photo…';
     const blob=await compressMomentPhoto(draft.file);if(!alive())return;
     draft.path=uid+'/replies/'+draft.id+'.jpg';
     const response=await storage.upload(draft.path,blob,{contentType:'image/jpeg',cacheControl:'0',upsert:false});
     if(!alive())return;
     if(response.error){const check=await storage.download(draft.path);if(check.error||!check.data)throw Error('Photo upload failed. Try again.');}
     if(!alive())return;draft.uploaded=true;
    }
    payload={...payload,id:draft.id,photo_path:draft.path};threadStatus.textContent='Posting your photo reply…';
   }
   let data;
   try{data=await threadAction(name,{target:key,...payload});}
   catch(e){
    // An ambiguous response may have committed the reply. Recover it without
    // creating a new comment or trophy event; the stable ID remains on retry.
    if(!draft||!alive())throw e;
    const check=await threadAction('thread',{target:key});
    if(!check.comments?.some(c=>c.id===draft.id&&c.photo_path===draft.path))throw e;
    data=check;
   }
   if(!alive())return;
   if(name==='delete_comment'&&typeof data.removed_photo==='string')void cleanup([data.removed_photo]);
   threadBusy=false;drawThread(data);threadStatus.textContent=name==='comment'?'Comment posted!':'Saved!';
   if(name==='comment'){message.value='';resetReply(false);}
   void refreshPrivateHub(true);window.dispatchEvent(new Event('arcade-moments-trophies-changed'));
  }
  catch(e){if(alive())threadStatus.textContent=e.message;}
  finally{if(request===threadGeneration){threadBusy=false;commentSubmit.disabled=false;threadClose.disabled=false;replyFile.disabled=false;replyRemove.disabled=false;message.disabled=false;}}
 }
 discussion.addEventListener('cancel',e=>{if(threadBusy)e.preventDefault();});
 discussion.addEventListener('close',()=>{threadGeneration++;target=null;threadBusy=false;commentSubmit.disabled=false;threadClose.disabled=false;replyFile.disabled=false;replyRemove.disabled=false;message.disabled=false;resetReply(true);clearThreadMedia();choiceBox.replaceChildren();commentsBox.replaceChildren();});
 commentForm.addEventListener('submit',e=>{e.preventDefault();if(message.value.trim()||(isMomentThread(target)&&replyDraft))void writeThread('comment',{id:replyDraft?.id||crypto.randomUUID(),message:message.value.trim()});else threadStatus.textContent='Write a reply or add a photo.';});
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