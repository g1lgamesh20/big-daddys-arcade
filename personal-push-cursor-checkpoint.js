/* Server-only, disabled-by-default cursor checkpoint adapter.
 * Enqueue every verified event BEFORE advancing its stream cursor.
 * Duplicate enqueue returns false without error; this is safe on replay
 * because the private outbox enforces event-key uniqueness.
 */
const validId=n=>Number.isSafeInteger(n)&&n>=0;
export async function advancePersonalPushCursor({
  db,stream,expectedId,nextId,enabled=false
}={}) {
  if(!enabled) return {mode:"disabled",advanced:false};
  if(!db||typeof db.rpc!=="function"||
     !["comments","reactions"].includes(stream)||
     !validId(expectedId)||!validId(nextId)||nextId<expectedId)
    throw new Error("Invalid private cursor advance");
  const {data,error}=await db.rpc("arcade_personal_push_advance_cursor",{
    p_stream:stream,p_expected_id:expectedId,p_next_id:nextId
  });
  if(error) throw new Error("Private cursor advance failed");
  if(data!==true) throw new Error("Cursor changed concurrently; re-read before retry");
  return {mode:"enabled",advanced:true};
}
