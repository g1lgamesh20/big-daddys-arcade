"""Annual Thursday Challenge replacement calendar (Eastern calendar dates)."""
from datetime import date, timedelta
from pathlib import Path
import json
STATE=Path(__file__).resolve().parents[1]/'thursday-challenge-state.json'

def holy_thursday(year):
    a=year%19; b=year//100; c=year%100; d=b//4; e=b%4
    f=(b+8)//25; g=(b-f+1)//3
    h=(19*a+b-d-g+15)%30; i=c//4; k=c%4
    l=(32+2*e+2*i-h-k)%7; m=(a+11*h+22*l)//451
    day=date(year,(h+l-7*m+114)//31,(h+l-7*m+114)%31+1)
    return day-timedelta(days=3)

def olympics_thursday(day):
    if isinstance(day,str):
        try: day=date.fromisoformat(day)
        except ValueError:return False
    return isinstance(day,date) and day.year>=2027 and day==holy_thursday(day.year)

def frozen_thursday(day):
    if olympics_thursday(day):return True
    key=day.isoformat() if isinstance(day,date) else day
    state=json.loads(STATE.read_text()) if STATE.exists() else {}
    return key in state.get('fight_club_history',{})

def adjacent_thursdays(previous,current):
    expected=previous+timedelta(days=7)
    while frozen_thursday(expected):expected+=timedelta(days=7)
    return expected==current
