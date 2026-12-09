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
   if(kind==="fatality"){
    // Original synthesized impact: low sweep, metallic crack, growl, final boom.
    const sweep=(from,to,at,duration,type,level)=>{
     const o=audio.createOscillator(),g=audio.createGain();o.type=type;
     o.frequency.setValueAtTime(from,at);o.frequency.exponentialRampToValueAtTime(to,at+duration);
     g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(level,at+.018);
     g.gain.exponentialRampToValueAtTime(.0001,at+duration);
     o.connect(g).connect(audio.destination);o.start(at);o.stop(at+duration+.02);
    };
    const impact=(at,duration,frequency,level,type)=>{
     const length=Math.ceil(audio.sampleRate*duration),buffer=audio.createBuffer(1,length,audio.sampleRate);
     const data=buffer.getChannelData(0);for(let j=0;j<length;j++)data[j]=(Math.random()*2-1)*Math.pow(1-j/length,2);
     const source=audio.createBufferSource(),filter=audio.createBiquadFilter(),g=audio.createGain();
     source.buffer=buffer;filter.type=type;filter.frequency.value=frequency;filter.Q.value=.8;
     g.gain.setValueAtTime(level,at);g.gain.exponentialRampToValueAtTime(.0001,at+duration);
     source.connect(filter).connect(g).connect(audio.destination);source.start(at);source.stop(at+duration);
    };
    sweep(95,30,t,.58,"sine",.25);sweep(150,44,t,.42,"triangle",.12);
    impact(t+.19,.31,1700,.19,"bandpass");sweep(880,145,t+.19,.28,"triangle",.12);
    impact(t+.32,.26,630,.16,"lowpass");
    sweep(120,38,t+.40,.75,"sawtooth",.09);sweep(76,28,t+.44,.80,"triangle",.13);
    impact(t+1.18,.63,280,.24,"lowpass");sweep(83,24,t+1.18,.79,"sine",.25);
   }
   if(kind==="ghost"){[440,349,261,196].forEach((f,i)=>{tone(f,t+i*.16,.48,"sine");tone(f*1.013,t+i*.16,.48,"triangle");});}
   if(kind==="decline"){for(let i=0;i<3;i++){tone(480,t+i*.23,.18,"square");tone(310,t+i*.23+.09,.13,"square");}}
  }catch{/* audio is optional */}
 }

