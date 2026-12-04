// Deterministic Roast Roulette for already-verified completed Duels.
// No network, DB writes, or notifications.
const variants = {
 challenger_win: [
  "{challenger} CALLED OUT {opponent} AT {game}... AND BACKED IT UP!",
  "{challenger} TALKED THE TALK AND WALKED THE WALK! {opponent} GOES DOWN AT {game}!",
  "{challenger} PICKED THE FIGHT AND FINISHED IT! {opponent} FALLS AT {game}!"
 ],
 opponent_win: [
  "{challenger} PICKED THE GAME. {challenger} PICKED THE FIGHT. {opponent} PICKED UP THE WIN!",
  "{challenger} CHALLENGED {opponent} AT {game}... AND GOT SCHOOLED AT THEIR OWN GAME!",
  "BACKFIRE! {challenger} WROTE THE CHALLENGE. {opponent} WROTE THE OBITUARY. GAME OVER!"
 ],
 tie: [
  "{challenger} AND {opponent} GO TOE-TO-TOE AT {game}... A DEAD HEAT!",
  "DOUBLE K.O.! {challenger} AND {opponent} REFUSE TO BLINK AT {game}!"
 ]
} as const;
export type CompletedEvent = {
 event_key: string; event_type: string; duel_id: string;
 challenger_name: string; opponent_name: string; game_name: string;
 challenger_score: number | null; opponent_score: number | null; winner_name: string | null;
 resolution_type?: string | null;
 push_delivered_at?: string | null; push_claimed_at?: string | null;
};
export async function completedRoast(event: CompletedEvent) {
 const expected = `duel-public:${event.duel_id}:completed`;
 if (event.event_key !== expected || event.event_type !== "completed")
  throw new Error("invalid completed event");
 if (event.push_delivered_at || event.push_claimed_at)
  throw new Error("announcement already claimed or delivered");
 const {challenger_name: challenger, opponent_name: opponent, game_name: game} = event;
 if (![challenger, opponent, game].every(v => typeof v === "string" && v.trim()))
  throw new Error("missing participant or game");
 const a = event.challenger_score, b = event.opponent_score;
 const valid=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
 const kind=event.resolution_type;
 if(kind && kind!=="played"){
  let body:string;
  if(kind==="challenger_no_show"&&a===null&&valid(b)&&event.winner_name===opponent)
   body=`👻 ${opponent} BEATS THE GHOST! ${challenger} did not submit a qualifying score at ${game}. ${opponent}: ${b.toLocaleString("en-US")}.`;
  else if(kind==="opponent_no_show"&&valid(a)&&b===null&&event.winner_name===challenger)
   body=`👻 ${challenger} BEATS THE GHOST! ${opponent} did not submit a qualifying score at ${game}. ${challenger}: ${a.toLocaleString("en-US")}.`;
  else if(kind==="double_no_show"&&a===null&&b===null&&event.winner_name===null)
   body=`👻 DOUBLE GHOSTED! ${challenger} and ${opponent} both missed the Duel at ${game}. No winner.`;
  else throw new Error("invalid reviewed no-show result");
  return {title:"⚔️ BIG DADDY'S ARCADE — DUEL UPDATE!",body,outcome:kind,variant:0,event_key:expected};
 }
 if (!valid(a)||!valid(b))
  throw new Error("missing verified scores");
 const outcome = a > b ? "challenger_win" : b > a ? "opponent_win" : "tie";
 const winner = a > b ? challenger : b > a ? opponent : null;
 if (event.winner_name !== winner) throw new Error("winner mismatch");
 const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256",
  new TextEncoder().encode(event.event_key + ":" + outcome)));
 let n = 0n;
 for (const v of bytes.slice(0,8)) n = (n << 8n) | BigInt(v);
 const messages = variants[outcome];
 const index = Number(n % BigInt(messages.length));
 const body = messages[index].replace(/\{(challenger|opponent|game)\}/g,
  (_match, key: string) => ({challenger, opponent, game})[key as "challenger"|"opponent"|"game"]);
 return {title: "⚔️ BIG DADDY'S ARCADE — DUEL UPDATE!",
  body: `${body} ${challenger}: ${a.toLocaleString("en-US")} | ${opponent}: ${b.toLocaleString("en-US")}.`,
  outcome, variant: index, event_key: expected};
}
