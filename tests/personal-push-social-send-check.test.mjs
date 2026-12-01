import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const code=await readFile(new URL("../personal-push-social-send-check.js",import.meta.url),"utf8");
const {decideSocialPushDelivery:decide}=await import("data:text/javascript,"+encodeURIComponent(code));
const owner="11111111-1111-4111-8111-111111111111";
const other="22222222-2222-4222-8222-222222222222";
const event={kind:"medal_trash_talk",status:"reserved",score_id:42,
 recipient_player_id:owner,event_key:"medal-trash-talk:comment:17"};
const source={id:17,score_id:42,is_hidden:false,is_deleted:false,player_initials:"VJG"};
const medal={scoreId:42,verified:true,isMedal:true,ownerPlayerId:owner,ownerHandle:"DON"};
const valid={event,source,medal,recipientPlayerId:owner,
 moderationChecked:true,medalChecked:true,enabled:true};
test("off by default",()=>assert.equal(decide({...valid,enabled:false}).send,false));
test("verified current medal and visible comment are eligible",()=>assert.deepEqual(decide(valid),{send:true,reason:"eligible"}));
test("hidden, deleted or uncertain moderation blocks delivery",()=>{
 for(const change of [{is_hidden:true},{is_deleted:true},{is_hidden:null},{is_deleted:undefined}])
   assert.equal(decide({...valid,source:{...source,...change}}).send,false);
});
test("displaced medal and recipient mismatch block delivery",()=>{
 assert.equal(decide({...valid,medal:{...medal,isMedal:false}}).send,false);
 assert.equal(decide({...valid,medal:{...medal,ownerPlayerId:other}}).send,false);
 assert.equal(decide({...valid,recipientPlayerId:other}).send,false);
});
test("comment ID, score ID and event identity must match",()=>{
 assert.equal(decide({...valid,source:{...source,id:18}}).send,false);
 assert.equal(decide({...valid,source:{...source,score_id:43}}).send,false);
 assert.equal(decide({...valid,event:{...event,status:"pending"}}).send,false);
});
test("self-comment and missing independent verification block delivery",()=>{
 assert.equal(decide({...valid,source:{...source,player_initials:"DON"}}).send,false);
 assert.equal(decide({...valid,moderationChecked:false}).send,false);
 assert.equal(decide({...valid,medalChecked:false}).send,false);
});
