import ast, json, tempfile
from datetime import datetime, timezone
from pathlib import Path
src=Path(__file__).with_name('update_legends.py')
tree=ast.parse(src.read_text())
functions=[n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name in ('build','papa_points')]
def numeric(x): return str(x).isdigit()
def rank_key(game,score): return score if str(game)=='2' else -score
def better(game,a,b): return rank_key(game,a)<rank_key(game,b)
def public_fields(game,score): return {}
with tempfile.TemporaryDirectory() as tmp:
    OUTPUT=Path(tmp)/'legends.json'
    OUTPUT.with_name('iscored-game-tags.json').write_text(json.dumps({'games':{'1':{'category':'Arcade'},'2':{'category':'Console'}}}))
    exec(compile(ast.Module(body=functions,type_ignores=[]),'<summary>','exec'))
    def row(player,game,score,id): return {'name':player,'gameName':str(game),'game':game,'score':score,'id':id,'date':'2026-12-21'}
    result=build({'scores':[row('DON',1,100,1),row('DON',1,80,2),row('FO',1,100,3),row('SPC',1,50,4),row('DON',2,20,5),row('FO',2,10,6)]})
    ranks={x['player']:x for x in result['standings']}
    assert ranks['DON']['games']==2 and ranks['DON']['gold']==1 and ranks['DON']['silver']==1
    assert ranks['SPC']['bronze']==1
    summary=result['player_game_stats']['DON']
    assert summary['categories']=={'Arcade':1,'Console':1}
    assert [(r['rank'],r['competitors']) for r in summary['strongest']]==[(1,3),(2,2)]
    assert len(result['champions'])==3
    print('Player mastery coverage preserves tie ranks, low-score ordering and unique game counts')
