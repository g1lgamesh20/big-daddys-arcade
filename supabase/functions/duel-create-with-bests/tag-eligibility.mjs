export function playableIds(data, minimum=300){
 if(data?.schema_version!==1||!data.games||Array.isArray(data.games)||
    !Array.isArray(data.active_ids)||data.active_ids.length<minimum||
    !Array.isArray(data.unavailable_tag_ids)||
    !data.active_ids.every(id=>typeof id==='string'&&/^[0-9]{1,12}$/.test(id))||
    new Set(data.active_ids).size!==data.active_ids.length)throw Error('tag inventory unavailable');
 const active=new Set(data.active_ids), unavailable=new Set(data.unavailable_tag_ids);
 if([...unavailable].some(id=>!active.has(id)))throw Error('invalid tag inventory');
 return new Set(data.active_ids.filter(id=>{
   const tags=data.games[id]?.tags;
   return id!=='1'&&!unavailable.has(id)&&Array.isArray(tags)&&tags.every(t=>typeof t==='string'&&t.trim().toLowerCase()!=='unplayable');
 }));
}
export function filterLegacyPools(data,allowed){
 return {...data,pools:Object.fromEntries(Object.entries(data.pools).map(([k,rows])=>[k,rows.filter(g=>allowed.has(String(g.id)))]))};
}
export function filterMultiplayerPool(rows,allowed){
 // Deliberately curated local games without an iScored ID retain their own approval.
 return rows.filter(item=>item.game.iscored_id==null||allowed.has(String(item.game.iscored_id)));
}
