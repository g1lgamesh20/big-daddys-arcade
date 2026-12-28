#!/usr/bin/env python3
"""Archive an operator-authored bulletin from an authenticated GitHub workflow."""
import datetime,json,os,uuid
from pathlib import Path
p=Path(__file__).resolve().parent.parent/'arcade-news.json'
title=os.environ.get('ANNOUNCEMENT_TITLE','').strip()
message=os.environ.get('ANNOUNCEMENT_MESSAGE','').strip()
if not title or len(title)>80 or not message or len(message)>240: raise SystemExit('Title (1-80) and message (1-240) required')
requested=os.environ.get('BULLETIN_ID','').strip()
if requested:
    try: bulletin_id=str(uuid.UUID(requested))
    except ValueError: raise SystemExit('Invalid bulletin ID')
    if bulletin_id!=requested: raise SystemExit('Invalid canonical bulletin ID')
else: bulletin_id=str(uuid.uuid4())
data=json.loads(p.read_text(encoding='utf-8'))
items=data.get('bulletins',[])
existing=[item for item in items if item.get('id')==bulletin_id]
if existing:
    if len(existing)!=1 or existing[0].get('title')!=title or existing[0].get('message')!=message:
        raise SystemExit('Bulletin ID conflict; nothing changed')
    created=False
else:
    items.insert(0,{'id':bulletin_id,'title':title,'message':message,'created_at':datetime.datetime.now(datetime.timezone.utc).isoformat()})
    p.write_text(json.dumps({'bulletins':items[:100]},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    created=True
if output:=os.environ.get('GITHUB_OUTPUT'):
    with open(output,'a',encoding='utf-8') as f:
        f.write(f'created={str(created).lower()}\nbulletin_id={bulletin_id}\n')
print('Bulletin archived' if created else 'Bulletin already exists; no duplicate or push')
