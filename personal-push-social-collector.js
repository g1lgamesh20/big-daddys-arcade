/* Server-only read adapter for Supabase social events.
 * Caller supplies a privileged server Supabase client; this module never
 * stores credentials, enqueues messages or calls OneSignal.
 * Strictly bounded pages; cursor starts at operator-approved activation.
 */
const validTime=s=>typeof s==="string" && Number.isFinite(Date.parse(s));
const validCursor=n=>Number.isSafeInteger(n)&&n>=0;
async function readRows(db,table,columns,cursor,limit) {
  const {data,error}=await db.from(table).select(columns)
    .gt("id",cursor).order("id",{ascending:true}).limit(limit);
  if(error) throw new Error("Social event collection failed");
  if(!Array.isArray(data)) throw new Error("Invalid social event result");
  return data;
}
export async function collectSocialEvents({
  db,commentCursor,reactionCursor,limit=100,enabled=false
}={}) {
  if(!enabled) return {mode:"disabled",comments:[],reactions:[],
    nextCommentCursor:commentCursor,nextReactionCursor:reactionCursor};
  if(!db||typeof db.from!=="function"||!validCursor(commentCursor)||
     !validCursor(reactionCursor)||!Number.isInteger(limit)||limit<1||limit>500)
    throw new Error("Invalid server collector configuration");
  const comments=await readRows(db,"arcade_comments",
    "id,score_id,player_initials,created_at,is_hidden",commentCursor,limit);
  const reactions=await readRows(db,"arcade_reaction_events",
    "id,score_id,player_initials,occurred_at,event_action,new_reaction",reactionCursor,limit);
  const advance=(rows,cursor)=>{
    let previous=cursor;
    for(const row of rows) {
      if(!Number.isSafeInteger(row.id)||row.id<=previous)
        throw new Error("Invalid or unordered event cursor");
      previous=row.id;
    }
    return previous;
  };
  return {mode:"read-only",comments,reactions,
    nextCommentCursor:advance(comments,commentCursor),
    nextReactionCursor:advance(reactions,reactionCursor),
    hasMore:comments.length===limit||reactions.length===limit};
}
