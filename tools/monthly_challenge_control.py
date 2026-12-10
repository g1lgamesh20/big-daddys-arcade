import json,re
from pathlib import Path
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
ROOT=Path(__file__).resolve().parents[1]
def month_now():
    return datetime.now(timezone.utc).astimezone(ZoneInfo('America/New_York')).strftime('%Y-%m')
def eligible(month, root=ROOT):
    config=json.loads((root/'monthly-challenge-control.json').read_text())
    start=config.get('eligible_from')
    return config.get('schema_version')==1 and config.get('enabled') is True and isinstance(start,str) and re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])',start) is not None and month>=start
def next_month(month):
    y,m=map(int,month.split('-'))
    return f'{y+(m==12):04d}-{m%12+1:02d}'
if __name__=='__main__':
    import sys
    path=ROOT/'monthly-challenge-control.json'
    prior=json.loads(path.read_text())
    if sys.argv[1]=='pause':
        config={'schema_version':1,'enabled':False,'eligible_from':None}
    elif sys.argv[1]=='enable':
        config=prior if prior.get('enabled') is True else {'schema_version':1,'enabled':True,'eligible_from':next_month(month_now())}
    else:raise SystemExit('Unknown action')
    path.write_text(json.dumps(config,indent=2)+'\n')
    print(config)
