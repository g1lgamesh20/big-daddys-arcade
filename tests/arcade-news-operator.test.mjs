import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler,parseAction,workflowRequest,authorized} from '../supabase/functions/arcade-news-operator/core.mjs';
const id='ec0dd41b-df9a-42b9-9bc7-46b345438ae7';
const user={is_anonymous:false,app_metadata:{providers:['github']}}, role={iscored_handle:'DON',is_admin:true};
const publish={action:'publish',title:' News ',message:' Text ',send_push:true,bulletin_id:id};
const del={action:'delete',bulletin_id:id,confirm_delete:true};
const request=(payload,token='token',origin='https://g1lgamesh20.github.io')=>new Request('https://edge.example/news',{method:'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),Origin:origin},body:JSON.stringify(payload)});
test('verified nonanonymous GitHub DON role is mandatory',()=>{
  assert(authorized(user,role));assert(!authorized(user,{...role,iscored_handle:'SPC'}));assert(!authorized(user,{...role,is_admin:false}));assert(!authorized({...user,is_anonymous:true},role));assert(!authorized({...user,app_metadata:{providers:['email']}},role));
});
test('validate and restrict dispatch to known workflows, main, exact IDs',()=>{
  assert.deepEqual(workflowRequest(parseAction({...publish,workflow:'attack.yml',ref:'other'})),{workflow:'arcade-bulletin.yml',body:{ref:'main',inputs:{title:'News',message:'Text',send_push:true,bulletin_id:id}}});
  assert.equal(workflowRequest(parseAction(del)).workflow,'arcade-bulletin-manage.yml');
  for(const a of [{...del,confirm_delete:false},{...del,bulletin_id:'bad'},{...publish,title:' '.repeat(80)},{...publish,message:'x'.repeat(241)},{...publish,send_push:'true'},{action:'edit'},null])assert.equal(parseAction(a),null);
});
test('unauthenticated, non-DON, forged origin never dispatch',async()=>{
  let calls=0;
  for(const identity of [null,{user,role:{iscored_handle:'SPC',is_admin:true}},{user:{...user,is_anonymous:true},role}]){
    const handler=createHandler({authenticate:async()=>identity,list:async()=>[],dispatch:async()=>{calls++;},status:async()=>{}});
    assert.equal((await handler(request(publish))).status,403);
    assert.equal((await handler(request(del,null))).status,401);
    assert.equal((await handler(request(publish,'token','https://other.example'))).status,403);
  }
  assert.equal(calls,0);
});
test('list, publish, delete and run status require verified role; safe idempotency',async()=>{
  let calls=[];let items=[{id,title:'News',message:'Text'}];
  const h=createHandler({authenticate:async()=>({user,role}),list:async()=>items,dispatch:async r=>{calls.push(r);return {run_id:123};},status:async()=>({status:'completed',conclusion:'success',bulletins:items})});
  assert.deepEqual((await (await h(request({action:'list'}))).json()).bulletins,items);
  assert((await (await h(request(publish))).json()).already_done);
  assert.equal((await h(request({...publish,title:'Other'}))).status,409);
  assert.equal((await (await h(request(del))).json()).run_id,123);
  assert.equal(calls[0].workflow,'arcade-bulletin-manage.yml');
  items=[];
  assert((await (await h(request(del))).json()).already_done);
  assert.equal((await (await h(request(publish))).json()).run_id,123);
  assert.equal(calls[1].workflow,'arcade-bulletin.yml');
  assert.equal((await (await h(request({action:'status',run_id:123}))).json()).conclusion,'success');
  assert.equal(calls.length,2);
});
test('dispatch error is reported without auto-retry',async()=>{
 let count=0;const h=createHandler({authenticate:async()=>({user,role}),list:async()=>[],dispatch:async()=>{count++;throw Error('private failure');}});
 const res=await h(request(publish));assert.equal(res.status,503);assert.equal(count,1);assert(!JSON.stringify(await res.json()).includes('private failure'));
});
