#!/usr/bin/env python3
import datetime as dt
import unittest
from workflow_read_gate import UTC, eligible, read_history, workbook_due

NOW = dt.datetime(2026, 12, 30, 14, 0, tzinfo=UTC)
SCORE = "update-legends.yml"
AWARD = "auto-challenge-awards.yml"
WORKBOOK = "guy-night-rankings.yml"
def row(age, conclusion): return NOW - dt.timedelta(minutes=age), conclusion

class GateTests(unittest.TestCase):
    def test_same_cooldown_all_origins(self):
        for force in (True, False):
            self.assertFalse(eligible([row(15,"failure")], NOW, SCORE, force=force)[0])
            self.assertFalse(eligible([row(15,"failure")], NOW, AWARD, force=force)[0])
        self.assertTrue(eligible([row(90,"failure")], NOW, SCORE)[0])
        self.assertTrue(eligible([row(150,"failure")], NOW, AWARD)[0])
    def test_repeat_failure_backoff(self):
        self.assertFalse(eligible([row(120,"failure"),row(210,"failure")], NOW, SCORE)[0])
        self.assertTrue(eligible([row(180,"failure"),row(270,"failure")], NOW, SCORE)[0])
        self.assertFalse(eligible([row(200,"failure"),row(400,"failure")], NOW, AWARD)[0])
        self.assertTrue(eligible([row(300,"failure"),row(450,"failure")], NOW, AWARD)[0])
    def test_spurious_success_dispatch(self):
        self.assertFalse(eligible([row(15,"success")], NOW, SCORE)[0])
        self.assertFalse(eligible([row(15,"success")], NOW, AWARD)[0])
        self.assertTrue(eligible([row(30,"success")], NOW, SCORE)[0])
        self.assertTrue(eligible([row(120,"success")], NOW, AWARD)[0])
        self.assertTrue(eligible([row(5,"success"),row(20,"failure")], NOW, SCORE, force=True)[0])
    def test_recovery_doesnt_count_noop(self):
        self.assertFalse(eligible([row(100,"success")], NOW, AWARD,recovery=True)[0])
        self.assertTrue(eligible([row(151,"success")], NOW, AWARD,recovery=True)[0])
    def test_daily_snapshots_and_dst(self):
        old = {"updated":"2026-12-29"}
        today = {"updated":"2026-12-30"}
        self.assertFalse(workbook_due(today,NOW,recovery=True)[0])
        self.assertTrue(workbook_due(old,NOW,recovery=True)[0])
        self.assertFalse(workbook_due(old,NOW.replace(hour=10,minute=29),recovery=True)[0])
        self.assertTrue(workbook_due(old,NOW.replace(hour=10,minute=30),recovery=True)[0])
        self.assertTrue(workbook_due(old,NOW.replace(hour=10,minute=0))[0])
        summer=dt.datetime(2026,7,1,9,30,tzinfo=UTC)
        self.assertTrue(workbook_due({"updated":"2026-06-30"},summer,recovery=True)[0])
        self.assertFalse(workbook_due({"updated":"2026-06-30"},summer-dt.timedelta(minutes=1),recovery=True)[0])
        self.assertRaises(ValueError,workbook_due,{"updated":"2026-12-31"},NOW)
    def test_workbook_failure_cap(self):
        self.assertFalse(eligible([row(180,"failure"),row(230,"failure")],NOW,WORKBOOK)[0])
        self.assertFalse(eligible([row(15,"failure")],NOW,WORKBOOK)[0])
        self.assertTrue(eligible([row(180,"failure")],NOW,WORKBOOK)[0])
        self.assertFalse(eligible([row(180,"failure"),row(230,"failure")],NOW,WORKBOOK,force=True)[0])
    def test_history_ignores_gate_only_success_current_run_and_pr(self):
        def run(i,age,result="success",event="workflow_dispatch",status="completed"):
            return {"id":i,"event":event,"status":status,"conclusion":result,"head_branch":"main","updated_at":row(age,result)[0].isoformat()}
        runs = [run(5,0,status="in_progress"),run(4,1,event="pull_request"),run(3,5),run(2,15,"failure"),run(1,120)]
        def api(path):
            if "/workflows/" in path: return {"total_count":len(runs),"workflow_runs":runs}
            i = int(path.split("/runs/")[1].split("/")[0])
            r = next(run for run in runs if run["id"]==i)
            j = {"name":"awards","conclusion":"skipped" if i==3 else r["conclusion"],"completed_at":r["updated_at"]}
            return {"total_count":1,"jobs":[j]}
        rows,pending = read_history("owner/repo",AWARD,NOW,5,api=api)
        self.assertEqual(rows,[row(15,"failure"),row(120,"success")])
        self.assertFalse(pending)
        self.assertFalse(eligible(rows,NOW,AWARD)[0])
        self.assertTrue(read_history("owner/repo",AWARD,NOW,api=api,recovery=True)[1])
    def test_incomplete_history_fails_closed(self):
        with self.assertRaises(RuntimeError):
            read_history("owner/repo",SCORE,NOW,api=lambda p:{"total_count":101,"workflow_runs":[]})
if __name__ == "__main__": unittest.main()
