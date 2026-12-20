import {eligibleProfiles,assignOpening,FORMATS} from './multiplayer-catalog.mjs';

export const MULTIPLAYER_LABELS=Object.freeze({
 co_op:'Co-Op',frenemies:'Frenemies',head_to_head:'Head-to-Head',
 themed_battles:'Themed Battles',multiplayer_frenzy:'Multiplayer Frenzy'
});
export function enabledMultiplayerPool(catalog,n,hardware=['cabinet','pong_table']){
 return eligibleProfiles(catalog,n,{hardware,productionOnly:true});
}
export function multiplayerFormats(pool){
 return FORMATS.filter(format=>pool.some(x=>x.profile.format===format));
}
function choose(items,rand){
 if(!items.length)throw Error('empty selection');
 const i=rand(items.length);
 if(!Number.isInteger(i)||i<0||i>=items.length)throw Error('invalid random index');
 return items[i];
}
export function pickMultiplayer(pool,rand,{format=null,previous=null,requireNewGame=false}={}){
 let options=pool.filter(x=>format===null||x.profile.format===format);
 if(!options.length)return null;
 const priorIds=new Set((previous?.games||[]).map(g=>String(g.id)));
 const fresh=options.filter(x=>!priorIds.has(x.game.id));
 if(fresh.length)options=fresh;else if(requireNewGame)return null;
 const formats=multiplayerFormats(options);
 const chosenFormat=format??choose(formats,rand);
 return choose(options.filter(x=>x.profile.format===chosenFormat),rand);
}
export function buildMultiplayerRecord(item,players,shuffle){
 if(!item||!item.profile.production_enabled||item.profile.readiness!=='dry_run'||!['keep','verified'].includes(item.game.status)||item.attendance!==players.length)throw Error('ineligible multiplayer profile');
 const {game,profile}=item;
 const order=shuffle([...players]);
 if(order.length!==players.length||new Set(order).size!==players.length||order.some(p=>!players.includes(p)))throw Error('invalid shuffle');
 const assigned=assignOpening(profile,order);
 const variant=profile.format==='multiplayer_frenzy'?(profile.heat_size===3?'Three-Way Frenzy':'Four-Way Frenzy'):profile.format==='head_to_head'?(profile.outcome==='team'?'2 vs. 2':'1 vs. 1'):null;
 return {
   attendance:players.length,event_id:profile.format,event_name:MULTIPLAYER_LABELS[profile.format],
   participants:[...players],order,teams:assigned.teams,heats:assigned.heats,boss:null,
   games:[{id:game.id,name:game.name,iscored_id:game.iscored_id}],status:'open',
   multiplayer:{schema_version:1,profile_id:profile.id,variant,theme:profile.theme,
      heat_size:profile.heat_size,simultaneous_players:profile.simultaneous_players,
      outcome:profile.outcome,hardware:profile.hardware,rule:profile.rule,
      qualification:profile.qualification[players.length]}
 };
}
// Official mix remains inactive unless separately configured to a valid integer.
export function officialMultiplayerRoll(pool,configuredPercent,rand){
 if(!pool.length||typeof configuredPercent!=='string'||!/^\d{1,3}$/.test(configuredPercent))return false;
 const percent=Number(configuredPercent);return percent>0&&percent<=100&&rand(100)<percent;
}
