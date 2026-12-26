export function formatWeeklyRecap(recap) {
  if(!recap||!/^\d{4}-\d{2}-\d{2}$/.test(recap.week_start)||!/^\d{4}-\d{2}-\d{2}$/.test(recap.week_end)||!Array.isArray(recap.players))return null;
  const players=recap.players;
  if(!players.length||players.some(p=>!p||typeof p.player!=="string"||!/^[A-Z0-9 ]{1,24}$/.test(p.player)||!Number.isInteger(p.correct)||p.correct<0||p.correct>7||
      !Number.isInteger(p.participation)||p.participation<p.correct||p.participation>7||!Number.isInteger(p.rank)||p.rank<1||!Number.isInteger(p.active_streak)||p.active_streak<0))return null;
  const ranks=[1,2,3], medal=["🥇","🥈","🥉"];
  const groups=ranks.map((rank,i)=>{const tied=players.filter(p=>p.rank===rank);return tied.length?medal[i]+" "+tied.map(p=>p.player+" "+p.correct+"/7"+(p.active_streak?" 🔥"+p.active_streak:"")).join(", "):""}).filter(Boolean);
  if(!groups.length)return null;
  const perfect=players.filter(p=>p.correct===7).length;
  const attendance=players.filter(p=>p.participation===7).length;
  let body=groups.join(" • ");
  if(body.length>180){
    const leader=players.find(p=>p.rank===1);
    body=medal[0]+" "+leader.player+" "+leader.correct+"/7"+(leader.active_streak?" 🔥"+leader.active_streak:"")+(players.filter(p=>p.rank===1).length>1?" (tied)":"")+". See full weekly standings.";
  }
  if(perfect)body+=" • "+perfect+" perfect "+(perfect===1?"week":"weeks")+"!";
  if(attendance)body+=" • "+attendance+" perfect attendance!";
  return {title:"🕹️ RETRO TRIVIA — WEEKLY RECAP",body};
}
