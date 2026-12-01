/* Server-only preference resolver; no direct table access or client claims.
 * An absent row returns null and blocks delivery, never default ON.
 */
export async function resolvePersonalPushPreference({db,playerId,kind,enabled=false}={}){
 if(!enabled)return {mode:"disabled",allowed:false};
 if(!db||typeof db.rpc!=="function"||
    typeof playerId!=="string"||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(playerId)||
    !["medal_props","medal_trash_talk"].includes(kind))
   throw new Error("Invalid private preference lookup");
 const {data,error}=await db.rpc("arcade_personal_push_preference",{
   p_player_id:playerId,p_kind:kind
 });
 if(error)throw new Error("Private preference lookup failed");
 return {mode:"enabled",allowed:data===true};
}
