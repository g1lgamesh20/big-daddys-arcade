import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const source=await readFile(new URL("../personal-push-social-collector.js",import.meta.url),"utf8");
const {collectSocialEvents}=await import("data:text/javascript,"+encodeURIComponent(source));
const mock=(records,calls)=>{
  const db={from:table=>({
    select:cols=>({
      gt:(column,cursor)=>({
        order:(sort,opts)=>({
          limit:async n=>{
            calls.push({table,cols,column,cursor,sort,n});
            return {data:(records[table]||[]).filter(r=>r.id>cursor).slice(0,n),error:null};
          }
        })
      })
    })
  })};
  return db;
};
test("collector is off by default and does not touch DB",async()=>{
  const out=await collectSocialEvents({db:{from(){throw Error("DB touched")}},
    commentCursor:5,reactionCursor:7});
  assert.equal(out.mode,"disabled");
});
test("reads bounded server pages and advances both cursors",async()=>{
  const calls=[];
  const db=mock({arcade_comments:[{id:6},{id:7}],
    arcade_reaction_events:[{id:8}]},calls);
  const out=await collectSocialEvents({db,commentCursor:5,reactionCursor:7,limit:2,enabled:true});
  assert.equal(out.nextCommentCursor,7);
  assert.equal(out.nextReactionCursor,8);
  assert.equal(out.hasMore,true);
  assert.equal(calls.length,2);
});
test("rejects invalid cursor and DB errors",async()=>{
  await assert.rejects(collectSocialEvents({db:mock({},[]),
    commentCursor:-1,reactionCursor:0,enabled:true}));
  await assert.rejects(collectSocialEvents({db:{from:()=>({
    select:()=>({gt:()=>({order:()=>({limit:async()=>({data:null,error:{code:"42501"}})})})})
  })},commentCursor:0,reactionCursor:0,enabled:true}));
});
test("does not advance cursor over invalid or unordered rows",async()=>{
  await assert.rejects(collectSocialEvents({db:mock({arcade_comments:[{id:2},{id:2}]},[]),
    commentCursor:0,reactionCursor:0,enabled:true}));
});
