/* Trophy Points v1. Read-only valuation of verified permanent trophy awards.
   One scoring authority for browser, comparison, gallery, and rank snapshots. */
(function(root){
'use strict';
const METRIC='trophy_points_v1'; // Legacy, preserved for existing history.
const FIRST_SEASON=2027;
const SEASON_TROPHY='legacy_trophy_hunter_of_the_year';
const SEASON_THRESHOLDS=Object.freeze({season_hunt_begins:1,season_points_25:25,season_points_50:50,season_points_100:100,season_points_250:250});
function isSeasonAchievement(row,catalog={}){
 const key=typeof row==='string'?row:trophyKey(row,catalog);
 return key===SEASON_TROPHY||key.startsWith('season_')||key.startsWith('legacy_season_')||key.startsWith('divine_season_')||catalog[key]?.category==='season';
}
const MODES=Object.freeze({competitive:'Competitive',legacy:'Legacy',classic:'Classic',season:'Season'});
function easternDay(now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
 return parts.year+'-'+parts.month+'-'+parts.day;
}
function seasonYear(now=new Date()){return Math.max(FIRST_SEASON,Number(easternDay(now).slice(0,4)));}
function metricFor(mode,year=seasonYear()){
 if(mode==='legacy')return METRIC;
 if(mode==='competitive')return 'trophy_competitive_v1';
 if(mode==='classic')return 'trophy_classic_v1';
 if(mode==='season'&&Number.isInteger(year)&&year>=FIRST_SEASON)return 'trophy_season_'+year+'_v1';
 throw Error('Invalid trophy ranking mode');
}
function isOlympic(row,catalog={}){
 const key=trophyKey(row,catalog);
 return key.startsWith('olympic_')||key.startsWith('arcade_olympics_')||key==='divine_ascended'||row.game==='Arcade Olympics'||catalog[key]?.category==='olympics';
}
function earnedYear(row,catalog={}){
 // Original event period takes priority over import/verification time.
 if(isOlympic(row,catalog)&&Number.isInteger(Number(row.event_year))&&/^20\d{2}$/.test(String(row.event_year)))return Number(row.event_year);
 if(/^20\d{2}-(0[1-9]|1[0-2])$/.test(String(row.event_month||'')))return Number(row.event_month.slice(0,4));
 const d=typeof row.date==='string'?row.date.trim():'';
 if(/^20\d{2}$/.test(d))return Number(d);
 if(/^20\d{2}-(0[1-9]|1[0-2])$/.test(d))return Number(d.slice(0,4));
 if(/^20\d{2}-\d{2}-\d{2}$/.test(d)){
  const t=Date.parse(d+'T00:00:00Z');
  return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===d?Number(d.slice(0,4)):null;
 }
 if(/^20\d{2}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(d)){
  const t=Date.parse(d);if(Number.isFinite(t))return Number(easternDay(new Date(t)).slice(0,4));
 }
 return null; // No guessing from verified_at or import date.
}
// Return only date precision actually supported by the verified event, never its import timestamp.
function earnedPeriod(row,catalog={}){
 const year=earnedYear(row,catalog);if(year===null)return null;
 let d=typeof row.date==='string'?row.date.trim():'';
 if(/^20\d{2}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(d)){
  const t=Date.parse(d);d=Number.isFinite(t)?easternDay(new Date(t)):'';
 }
 const validDay=/^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(Date.parse(d+'T00:00:00Z')).toISOString().slice(0,10)===d;
 const validMonth=/^20\d{2}-(0[1-9]|1[0-2])$/.test(d);
 const month=/^20\d{2}-(0[1-9]|1[0-2])$/.test(String(row.event_month||''))&&Number(row.event_month.slice(0,4))===year?row.event_month:null;
 if(month)return validDay&&d.startsWith(month+'-')?d:month;
 if((validDay||validMonth)&&Number(d.slice(0,4))===year)return d;
 return String(year);
}
const VALUES=Object.freeze({common:1,uncommon:2,rare:5,epic:10,legendary:15,divine:25,legacy:3});
const PLATINUM=50;
const normalize=value=>typeof value==='string'?value.trim().toUpperCase():'';
const aliases=Object.freeze({gotm_champion:'monthly_podium_1',gotm_podium_1:'monthly_podium_1',
 gotm_podium_2:'monthly_podium_2',gotm_podium_3:'monthly_podium_3',gotm_beat_average:'monthly_benchmark',
 gotm_beat_player_average:'monthly_average'});
const thresholdKinds=new Set(['daily_participation','thursday_participation','monthly_participation',
 'daily_streak','thursday_streak','monthly_streak','arcade_olympics_milestone','holiday_milestone',
 'personal_best_milestone','daily_champion_mastery','golden_encore','social_trash_talk','social_give_props']);
function trophyKey(award,catalog={}){
 const type=typeof award.type==='string'?award.type:'';
 const parts=award.id.split(':'),prefix=parts[0],tail=parts[parts.length-1];
 if(Object.hasOwn(aliases,type))return aliases[type];
 if(Object.hasOwn(aliases,prefix))return aliases[prefix];
 const milestone=prefix+':'+tail;
 if(parts.length===3&&normalize(parts[1])===normalize(award.player)&&/^\d+$/.test(tail)&&
    (Object.hasOwn(catalog,milestone)||thresholdKinds.has(prefix)))return milestone;
 return type||prefix||award.id;
}
function valueForRarity(key,rarity){
 if(!Object.hasOwn(VALUES,rarity))throw Error('Unclassified trophy rarity: '+key);
 return (key==='divine_platinum'||key==='trivia_year_platinum')?PLATINUM:VALUES[rarity];
}
function valueForKey(key,catalog){
 if(!catalog||!Object.hasOwn(catalog,key))throw Error('Trophy missing from point catalog: '+key);
 return valueForRarity(key,catalog[key].rarity);
}
function countedAwards(rows,countable=rows=>rows){
 if(!Array.isArray(rows))throw Error('Invalid trophy ledger');
 const seen=new Set(),out=[];
 for(const row of countable(rows)){
  if(!row||typeof row.id!=='string'||!row.id.trim()||typeof row.player!=='string'||!row.player.trim()||seen.has(row.id))continue;
  seen.add(row.id);out.push(row);
 }
 return out;
}
function eligibleAwards(rows,catalog,countable,mode='legacy',year=seasonYear()){
 metricFor(mode,year);
 return countedAwards(rows,countable).filter(row=>{
  if(mode==='competitive')return !isOlympic(row,catalog);
  if(mode==='season')return !isSeasonAchievement(row,catalog)&&earnedYear(row,catalog)===year;
  return true;
 });
}
function seasonProgress(rows,catalog,countable,year,through=easternDay()){
 const players=new Map();
 const dated=eligibleAwards(rows,catalog,countable,'season',year).map(row=>({row,date:earnedPeriod(row,catalog)}))
  .filter(x=>x.date&&x.date<=through).sort((a,b)=>a.date.localeCompare(b.date)||a.row.id.localeCompare(b.row.id));
 for(const {row,date} of dated){
  const player=normalize(row.player),p=players.get(player)||{player,points:0,count:0,months:new Set(),dates:{}};
  p.points+=valueForKey(trophyKey(row,catalog),catalog);p.count++;
  for(const [type,target] of Object.entries(SEASON_THRESHOLDS))if(p.points>=target&&!p.dates[type])p.dates[type]=date;
  if(date.length>=7)p.months.add(date.slice(5,7));
  if(p.months.size===12&&!p.dates.season_all_year_long)p.dates.season_all_year_long=date;
  players.set(player,p);
 }
 return [...players.values()].map(p=>({...p,months:[...p.months].sort()}));
}
function rankPlayers(rows,catalog,countable,mode='legacy',year=seasonYear()){
 if(!catalog||!Object.keys(catalog).length)throw Error('Trophy point catalog unavailable');
 const players=new Map();
 for(const row of eligibleAwards(rows,catalog,countable,mode,year)){
  const player=normalize(row.player),key=trophyKey(row,catalog),value=mode==='classic'?1:valueForKey(key,catalog);
  const p=players.get(player)||{player,count:0,points:0};
  p.count++;p.points+=value;players.set(player,p);
 }
 const sorted=[...players.values()].filter(p=>p.count>0).sort((a,b)=>b.points-a.points||a.player.localeCompare(b.player));
 let previous=null,rank=0;
 return sorted.map((p,i)=>{if(p.points!==previous)rank=i+1;previous=p.points;return {...p,rank};});
}
const api=Object.freeze({METRIC,VALUES,PLATINUM,FIRST_SEASON,SEASON_TROPHY,SEASON_THRESHOLDS,MODES,easternDay,seasonYear,metricFor,isOlympic,isSeasonAchievement,earnedYear,earnedPeriod,seasonProgress,trophyKey,valueForRarity,valueForKey,countedAwards,eligibleAwards,rankPlayers});
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.arcadeTrophyPoints=api;
})(typeof window==='undefined'?globalThis:window);
