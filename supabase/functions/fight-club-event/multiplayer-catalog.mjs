// Pure development-time catalog utilities; not imported by the live event handler yet.
export const FORMATS = Object.freeze(['co_op','frenemies','head_to_head','themed_battles','multiplayer_frenzy']);
const validCounts = n => Number.isInteger(n) && n >= 2 && n <= 15;
const statuses = new Set(['keep','verified','review','reserve','hold','removed','legacy']);
const blocked = new Set(['hold','removed','legacy','reserve']);
export function validateCatalog(catalog) {
  if (!catalog || catalog.schema_version !== 1 || !Array.isArray(catalog.games)) throw Error('invalid catalog schema');
  const released = catalog.state === 'release' && catalog.production_enabled === true;
  if (!released && (catalog.production_enabled !== false || catalog.state !== 'development_only')) throw Error('invalid catalog release state');
  const gameIds = new Set(), iscores = new Set();
  for (const game of catalog.games) {
    if (!game.id || gameIds.has(game.id) || !game.name || !statuses.has(game.status)) throw Error('invalid/duplicate game');
    gameIds.add(game.id);
    if (game.iscored_id !== null) {
      if (!/^\d+$/.test(game.iscored_id) || iscores.has(game.iscored_id)) throw Error('invalid/duplicate iScored ID');
      iscores.add(game.iscored_id);
    }
    if (!Array.isArray(game.profiles)) throw Error('invalid profiles');
    const ids = new Set();
    for (const p of game.profiles) {
      if (!p.id || ids.has(p.id) || !FORMATS.includes(p.format)) throw Error('invalid/duplicate profile');
      ids.add(p.id);
      if (blocked.has(game.status)) throw Error('excluded game has profile');
      if (typeof p.production_enabled !== 'boolean' || !['dry_run','review'].includes(p.readiness) || (p.production_enabled && (!released || p.readiness !== 'dry_run' || !['keep','verified'].includes(game.status)))) throw Error('invalid profile state');
      if (p.readiness === 'dry_run' && !['keep','verified'].includes(game.status)) throw Error('unapproved dry-run profile');
      if (!Number.isInteger(p.heat_size)||p.heat_size<2||p.heat_size>4||!Number.isInteger(p.simultaneous_players)||p.simultaneous_players<2||p.simultaneous_players>p.heat_size) throw Error('invalid player count');
      if (!['cabinet','pong_table'].includes(p.hardware)||!['individual','team'].includes(p.outcome)||typeof p.rule!=='string'||!p.rule.trim()) throw Error('invalid profile metadata');
      if (!Array.isArray(p.attendance)||!p.attendance.length||new Set(p.attendance).size!==p.attendance.length) throw Error('invalid attendance list');
      if (!p.qualification || Object.keys(p.qualification).length!==p.attendance.length) throw Error('invalid qualification');
      for (const n of p.attendance) {
        if (!validCounts(n)||n<p.heat_size||typeof p.qualification[n]!=='string'||!p.qualification[n].trim()) throw Error('missing qualification');
        if (p.format==='multiplayer_frenzy' && (!(p.heat_size===3?[3,6,9]:p.heat_size===4?[4,8,12]:[]).includes(n)||p.outcome!=='individual')) throw Error('invalid Frenzy attendance');
        if (p.format==='head_to_head' && p.outcome==='team' && (p.team_size!==2||p.heat_size!==4||n%2!==0||n<4)) throw Error('invalid two-on-two attendance');
        if (p.format==='head_to_head' && p.outcome==='individual' && (p.heat_size!==2||p.team_size!==null)) throw Error('invalid one-on-one');
        if (p.format==='co_op' && (p.outcome!=='team'||p.team_size!==p.heat_size||n%p.heat_size||n<2*p.heat_size)) throw Error('invalid Co-Op teams');
        if (p.format==='frenemies' && (p.outcome!=='individual'||n%p.heat_size)) throw Error('invalid Frenemies heats');
        if (p.format==='themed_battles' && (p.outcome!=='team'||!p.theme||n%p.heat_size||n<2*p.heat_size)) throw Error('invalid thematic teams');
      }
    }
  }
  return true;
}
export function eligibleProfiles(catalog,n,{hardware=['cabinet','pong_table'],includeReview=false,productionOnly=false}={}) {
  if(!validCounts(n)) return [];
  validateCatalog(catalog);
  if (productionOnly && catalog.production_enabled !== true) return [];
  const available=new Set(hardware);
  return catalog.games.flatMap(game=> blocked.has(game.status)?[]:game.profiles
    .filter(p=>p.attendance.includes(n)&&available.has(p.hardware)&&(includeReview||p.readiness==='dry_run')&&(!productionOnly||p.production_enabled===true))
    .map(p=>({game,profile:p,attendance:n,qualification:p.qualification[n]})));
}
// No production selection. Caller can inspect grouped attendance-driven options.
export function competitiveVariants(catalog,n,options) {
  const result={three_way:[],four_way:[],two_on_two:[],one_on_one:[]};
  for(const item of eligibleProfiles(catalog,n,options)) {
    const p=item.profile;
    if(p.format==='multiplayer_frenzy') result[p.heat_size===3?'three_way':'four_way'].push(item);
    if(p.format==='head_to_head') result[p.outcome==='team'?'two_on_two':'one_on_one'].push(item);
  }
  return result;
}

// Generate opening assignments only; no score or final-bracket state is stored.
// Caller supplies a shuffled order (server will own the shuffle in Stage 3).
export function assignOpening(profile, order) {
  if (!Array.isArray(order)||order.some(x=>typeof x!=='string'||!x.trim())||new Set(order).size!==order.length||!profile.attendance.includes(order.length)) throw Error('invalid participants');
  const groups = size => Array.from({length:order.length/size},(_,i)=>order.slice(i*size,(i+1)*size));
  if(profile.format==='themed_battles'&&profile.theme==='Monster Bash'){
    const labels=['George','Lizzie','Ralph'];
    const heats=groups(3);
    return {teams:labels.map((name,i)=>({id:'team'+(i+1),name,players:heats.map(h=>h[i])})),heats};
  }
  if(profile.outcome==='team'){
    if(!Number.isInteger(profile.team_size)||order.length%profile.team_size)throw Error('uneven teams');
    return {teams:groups(profile.team_size).map((players,i)=>({id:'team'+(i+1),players})),heats:[]};
  }
  if(profile.format==='head_to_head')return {teams:[],heats:[],order:[...order]};
  if(order.length%profile.heat_size)throw Error('uneven heats');
  return {teams:[],heats:groups(profile.heat_size)};
}
