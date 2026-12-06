// Pure private reminder copy; actual deadline is authoritative.
export function countdownCopy(stage:number,challenger:string,game:string,deadline:string,now:number){
 const titles:Record<number,string>={1080:"⚔️ YOUR RIVAL AWAITS!",360:"🛡️ WILL YOU ANSWER THE CALL?",180:"🪶 IS THAT A FEATHER I SEE?",60:"🐔 THE CHICKEN IS CIRCLING...",30:"🐔 THE CHICKEN IS GETTING CLOSER!",15:"🐔 CAN YOU HEAR THE CLUCKING?",5:"🐔 CHICKEN INCOMING!",2:"🚨 LAST CHANCE! SAVE YOUR HONOR!",0:"🐔 CHICKEN OUT!"};
 if(!titles[stage])throw Error("invalid reminder stage");
 const minutes=Math.max(1,Math.ceil((Date.parse(deadline)-now)/60000));
 const remaining=minutes>=60?Math.floor(minutes/60)+"h "+minutes%60+"m":minutes+" minute"+(minutes===1?"":"s");
 return {title:titles[stage],body:stage===0?"You failed to answer "+challenger+"’s challenge at "+game+". The Chicken badge is yours!":challenger+" challenged you at "+game+". "+remaining+" left to respond. Tap to answer the call."};
}
