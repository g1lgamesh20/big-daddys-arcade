/* REVIEW ONLY. Private server-side lookup of a comment at delivery time.
 * A missing row means deleted/unavailable. Never trust browser moderation flags.
 * This is not wired to the sending worker.
 */
export async function fetchCurrentCommentModeration({db,commentId,enabled=false}={}){
 if(!enabled)return {mode:"disabled",checked:false,source:null};
 if(!db||typeof db.from!=="function"||
    !Number.isSafeInteger(commentId)||commentId<=0)
   throw Error("Invalid moderation lookup");
 const {data,error}=await db.from("arcade_comments")
   .select("id,score_id,player_initials,is_hidden")
   .eq("id",commentId).maybeSingle();
 if(error)throw Error("Moderation lookup failed");
 if(data===null)return {mode:"checked",checked:true,source:null};
 if(!data||data.id!==commentId||
    !Number.isSafeInteger(data.score_id)||data.score_id<=0||
    typeof data.player_initials!=="string"||
    typeof data.is_hidden!=="boolean")
   throw Error("Invalid moderation record");
 return {mode:"checked",checked:true,
   source:{id:data.id,score_id:data.score_id,
     player_initials:data.player_initials,is_hidden:data.is_hidden,
     is_deleted:false}};
}
