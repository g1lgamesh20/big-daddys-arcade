/* Trophy Points v1. Read-only valuation of verified permanent trophy awards.
   One scoring authority for browser, comparison, gallery, and rank snapshots. */
(function(root){
'use strict';
const METRIC='trophy_points_v1';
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
 return key==='divine_platinum'?PLATINUM:VALUES[rarity];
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
function rankPlayers(rows,catalog,countable){
 if(!catalog||!Object.keys(catalog).length)throw Error('Trophy point catalog unavailable');
 const players=new Map();
 for(const row of countedAwards(rows,countable)){
  const player=normalize(row.player),key=trophyKey(row,catalog),value=valueForKey(key,catalog);
  const p=players.get(player)||{player,count:0,points:0};
  p.count++;p.points+=value;players.set(player,p);
 }
 const sorted=[...players.values()].filter(p=>p.count>0).sort((a,b)=>b.points-a.points||a.player.localeCompare(b.player));
 let previous=null,rank=0;
 return sorted.map((p,i)=>{if(p.points!==previous)rank=i+1;previous=p.points;return {...p,rank};});
}
const api=Object.freeze({METRIC,VALUES,PLATINUM,trophyKey,valueForRarity,valueForKey,countedAwards,rankPlayers});
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.arcadeTrophyPoints=api;
})(typeof window==='undefined'?globalThis:window);
