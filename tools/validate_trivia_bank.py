#!/usr/bin/env python3
"""Validate private reviewed question batches; never print answer keys or write them to Git."""
import argparse
import json
import re
import unicodedata
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse

def canonical(text):
    return " ".join(unicodedata.normalize("NFKC",text).casefold().split())

def validate(rows, existing=(), *, launch=False):
    if not isinstance(rows,list) or not rows:
        raise ValueError("Expected a nonempty question array")
    seen={canonical(x) for x in existing}
    counts={"classic":0,"modern":0}
    for i,q in enumerate(rows,1):
        def fail(field):raise ValueError(f"Row {i}: invalid or duplicate {field}")
        if not isinstance(q,dict):fail("question")
        prompt=q.get("prompt")
        if not isinstance(prompt,str) or not 8<=len(prompt.strip())<=280 or canonical(prompt) in seen:fail("prompt")
        seen.add(canonical(prompt))
        options=q.get("options")
        if not isinstance(options,list) or len(options)!=4 or any(not isinstance(o,str) or not 1<=len(o.strip())<=100 for o in options) or len({canonical(o) for o in options})!=4:fail("options")
        if type(q.get("correct_option")) is not int or not 1<=q["correct_option"]<=4:fail("answer index")
        for field,lo,hi in (("explanation",5,600),("category",2,80)):
            if not isinstance(q.get(field),str) or not lo<=len(q[field].strip())<=hi:fail(field)
        url=q.get("source_url")
        if not isinstance(url,str):fail("source URL")
        u=urlparse(url)
        if u.scheme!="https" or not u.hostname or u.username or u.password or u.hostname.endswith(".invalid"):fail("source URL")
        era=q.get("era")
        if era not in counts:fail("era")
        counts[era]+=1
        try:
            stamp=datetime.fromisoformat(q["reviewed_at"].replace("Z","+00:00"))
            if stamp.tzinfo is None:fail("review timestamp")
        except (ValueError,TypeError,KeyError,AttributeError):fail("review timestamp")
    if launch and (len(rows)!=365 or counts!={"classic":310,"modern":55}):
        raise ValueError("Initial launch requires 365 reviewed rows: 310 classic, 55 modern")
    return counts

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("private_json",type=Path)
    p.add_argument("--existing-prompts",type=Path,help="Optional private JSON array of existing prompt strings")
    p.add_argument("--launch",action="store_true")
    a=p.parse_args()
    print(validate(json.loads(a.private_json.read_text()),json.loads(a.existing_prompts.read_text()) if a.existing_prompts else (),launch=a.launch))
if __name__=="__main__":main()
