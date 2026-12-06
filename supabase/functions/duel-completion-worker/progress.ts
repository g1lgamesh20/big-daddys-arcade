// Private reminder copy: accepts participant and game only, never score values.
export function progressCopy(side:"challenger"|"opponent",name:string,game:string,duelId:string){
 const variants=side==="opponent"?[
 ["⚔️ THE CALL HAS BEEN ANSWERED!",name+" has answered the call and submitted a score for "+game+". Are you up to the challenge?"],
 ["⚔️ YOUR RIVAL HAS SPOKEN!",name+" has submitted a score for "+game+". Your move!"]
 ]:[
 ["⚔️ PROVE YOUR METTLE!",name+" has submitted a score for "+game+" and is ready to see what you're made of!"],
 ["⚔️ THE GAUNTLET HAS BEEN THROWN!",name+" has submitted a score for "+game+". Time to prove your worth!"]
 ];
 const n=[...duelId].reduce((sum,c)=>sum+c.charCodeAt(0),0)%variants.length;
 return {title:variants[n][0],body:variants[n][1].slice(0,220)};
}
