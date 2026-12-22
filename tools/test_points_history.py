import ast
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

# Isolate the pure helper without loading a scoreboard or contacting iScored.
tree = ast.parse(Path(__file__).with_name('update_legends.py').read_text())
node = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'points_history')
exec(compile(ast.Module(body=[node], type_ignores=[]), '<history>', 'exec'))
result = {'updated_at': '2026-12-23T02:00:00+00:00','standings':[{'player':'DON','points':123}]}
old = {'points_history':{'2026-12-14':{'DON':50},'2026-12-15':{'DON':100},'2026-12-22':{'DON':110},'2026-12-23':{'DON':999}}}
assert points_history(result,old)=={'2026-12-15':{'DON':100},'2026-12-22':{'DON':123}}
assert points_history(result,{})=={'2026-12-22':{'DON':123}}
assert points_history(result,{'points_history':None})=={'2026-12-22':{'DON':123}}
print('Observed score snapshot history tests passed')
