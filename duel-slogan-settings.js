// Player Pass is the only authority; never submit a player handle.
export function mountDuelSlogans({supabase,documentRef=document}){
 const get=id=>documentRef.getElementById(id);
 const panel=get('arcade-settings-panel'),form=get('duel-slogan-form'),fields=get('duel-slogan-fields'),a=get('duel-victory-slogan'),b=get('duel-defeat-slogan'),status=get('duel-slogan-status');
 if(!panel||!form||!fields||!a||!b||!status)return;
 let generation=0,loaded=false,saving=false,identity=null;
 function reset(){++generation;loaded=false;saving=false;fields.disabled=true;a.value=b.value='';status.textContent='Activate your Player Pass to customize your slogans.';}
 async function load(){
  const ticket=++generation;fields.disabled=true;status.textContent='Loading your Duel slogans…';
  try{
   const {data,error}=await supabase.rpc('arcade_my_duel_slogans');
   if(ticket!==generation)return;
   if(error||!data?.player)throw Error('Player Pass unavailable');
   a.value=data.victory||'';b.value=data.defeat||'';loaded=true;fields.disabled=false;status.textContent='Editing slogans for '+data.player+'.';
  }catch{if(ticket===generation)reset();}
 }
 panel.addEventListener('toggle',()=>{if(panel.open&&!loaded&&!saving)void load();});
 supabase.auth.onAuthStateChange((event,session)=>{
  if(event==='TOKEN_REFRESHED')return;
  const next=session?.user?.id||null;
  if(event==='SIGNED_IN'&&next&&next===identity&&loaded)return;
  identity=next;
  reset();if(panel.open&&event!=='SIGNED_OUT')setTimeout(()=>{if(panel.open&&!loaded)void load();},0);
 });
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(!loaded||saving)return;
  const ticket=generation;const victory=a.value.trim(),defeat=b.value.trim();
  if(Array.from(victory).length>80||Array.from(defeat).length>80){status.textContent='Each slogan can have at most 80 characters.';return;}
  saving=true;fields.disabled=true;status.textContent='Saving…';
  try{
   const {data,error}=await supabase.rpc('arcade_my_duel_slogans',{p_victory:victory,p_defeat:defeat});
   if(ticket!==generation)return;
   if(error||!data?.player)throw Error('Save failed');
   a.value=data.victory||'';b.value=data.defeat||'';status.textContent='✓ Slogans saved for '+data.player+'.';
  }catch{if(ticket===generation)status.textContent='Unable to save. Please try again.';}
  finally{if(ticket===generation){saving=false;fields.disabled=false;}}
 });
 if(panel.open)void load();
}
