import test from "node:test";
import assert from "node:assert/strict";
import {submittedMillis, firstEligible, verifyOperatorScores} from "./verification.ts";

const duel = {challenger_name:"FO",opponent_handle:"RDG",game_id:50217,
  created_at:"2026-12-04T01:00:00Z",score_deadline:"2026-12-11T05:00:00Z"};
const row=(id,name,score,date)=>({id,name,score,game:50217,date});
const rows=[row(1,"FO",100,"2026-12-10 22:59:59"),
  row(2,"RDG",200,"2026-12-10 22:59:58"),
  row(3,"FO",9999,"2026-12-10 23:00:00")];

test("Chicago winter cutoff converts to Eastern midnight",()=>{
  assert.equal(new Date(submittedMillis("2026-12-10 22:59:59")).toISOString(),
    "2026-12-11T04:59:59.000Z");
  assert.equal(new Date(submittedMillis("2026-12-10 23:00:00")).toISOString(),
    "2026-12-11T05:00:00.000Z");
});
test("Chicago summer cutoff handles DST",()=>{
  assert.equal(new Date(submittedMillis("2026-07-09 22:59:59")).toISOString(),
    "2026-07-10T03:59:59.000Z");
});
test("explicit offsets are respected",()=>{
  assert.equal(submittedMillis("2026-12-11T04:59:59Z"),
    submittedMillis("2026-12-10 22:59:59"));
});
test("first in-window approved score wins selection, not best score",()=>{
  assert.deepEqual(firstEligible(rows,"FO",50217,duel.created_at,duel.score_deadline),
    {id:"1",score:100});
});
test("matching verified operator scores allowed",()=>{
  assert.equal(verifyOperatorScores(duel,rows,100,200).ok,true);
});
test("mismatched operator score rejected",()=>{
  assert.equal(verifyOperatorScores(duel,rows,9999,200).ok,false);
});
test("missing approval holds",()=>{
  assert.equal(verifyOperatorScores(duel,rows.slice(0,1),100,200).reason,
    "awaiting-approval-reconciliation");
});
test("invalid and ambiguous timestamps fail closed",()=>{
  for(const date of ["bad","2026-02-30 12:00:00","2026-11-01 01:30:00"]){
    assert.throws(()=>submittedMillis(date));
  }
});
test("legacy AM/PM format accepted",()=>{
  assert.equal(submittedMillis("12/10/2026 10:59:59 PM"),
    submittedMillis("2026-12-10 22:59:59"));
});
