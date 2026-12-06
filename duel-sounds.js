/* Shared Duel sound effects: live response and Space Invader previews. */
let audio=null;
export function playDuelSound(kind, soundEnabled=()=>true){
  if(!soundEnabled())return;
  try{
   const Context=window.AudioContext||window.webkitAudioContext;
   if(!Context)return;
   audio ||= new Context();
   if(audio.state==="suspended")void audio.resume();
   const t=audio.currentTime;
   const tone=(freq,at,duration,type="sawtooth")=>{
    const o=audio.createOscillator(),g=audio.createGain();
    o.type=type;o.frequency.setValueAtTime(freq,at);
    g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(.12,at+.012);
    g.gain.exponentialRampToValueAtTime(.0001,at+duration);
    o.connect(g).connect(audio.destination);o.start(at);o.stop(at+duration+.01);
   };
   if(kind==="accept"){tone(950,t,.48);tone(1400,t+.055,.52);tone(540,t+.14,.4);}
   if(kind==="victory"){[392,523.25,659.25,784].forEach((f,i)=>tone(f,t+i*.11,.25,"triangle"));tone(1046.5,t+.46,.5,"triangle");}
   if(kind==="decline"){for(let i=0;i<3;i++){tone(480,t+i*.23,.18,"square");tone(310,t+i*.23+.09,.13,"square");}}
  }catch{/* audio is optional */}
 }

