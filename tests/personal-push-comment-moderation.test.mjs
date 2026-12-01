import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const source=await readFile(new URL("../personal-push-comment-moderation.js",import.meta.url),"utf8");
const {fetchCurrentCommentModeration:read}=await import("data:text/javascript,"+encodeURIComponent(source));
const comment={id:17,score_id:42,player_initials:"VJG",is_hidden:false};
function mock(data=comment,error=null){
 const calls=[];
 const db={from:t=>(calls.push(["from",t]),{
  select:fields=>(calls.push(["select",fields]),{
   eq:(field,id)=>(calls.push(["eq",field,id]),{
    maybeSingle:async()=>({data,error})
   })
  })
 })};
 return {db,calls};
}
test("disabled by default and no database access",async()=>{
 const {db,calls}=mock();
 assert.equal((await read({db,commentId:17})).checked,false);
 assert.equal(calls.length,0);
});
test("reads one current comment by ID with bounded columns",async()=>{
 const {db,calls}=mock();
 const result=await read({db,commentId:17,enabled:true});
 assert.equal(result.checked,true);
 assert.deepEqual(result.source,{...comment,is_deleted:false});
 assert.deepEqual(calls,[["from","arcade_comments"],
 ["select","id,score_id,player_initials,is_hidden"],["eq","id",17]]);
});
test("hidden comment is never relabeled visible",async()=>{
 const {db}=mock({...comment,is_hidden:true});
 const result=await read({db,commentId:17,enabled:true});
 assert.equal(result.source.is_hidden,true);
});
test("missing or deleted comment yields no source",async()=>{
 const {db}=mock(null);
 assert.deepEqual(await read({db,commentId:17,enabled:true}),
 {mode:"checked",checked:true,source:null});
});
test("lookup errors and uncertain moderation fail closed",async()=>{
 await assert.rejects(read({db:mock(null,{message:"denied"}).db,commentId:17,enabled:true}),/lookup failed/);
 await assert.rejects(read({db:mock({...comment,is_hidden:null}).db,commentId:17,enabled:true}),/Invalid moderation record/);
});
test("malformed identifiers fail before querying",async()=>{
 const {db,calls}=mock();
 await assert.rejects(read({db,commentId:0,enabled:true}),/Invalid moderation lookup/);
 assert.equal(calls.length,0);
});
