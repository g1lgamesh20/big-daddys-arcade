"""Offline Duel announcement copy. Does not send notifications or change awards.

Selection is deterministic per duel/event, so retries never change the copy.
A delivery worker must use the same event key and independently enforce idempotency.
"""
import hashlib

MESSAGES = {
    "challenger_win": (
        "{challenger} CALLED OUT {opponent} AT {game}... AND BACKED IT UP!",
        "{challenger} TALKED THE TALK AND WALKED THE WALK! {opponent} GOES DOWN AT {game}!",
        "{challenger} PICKED THE FIGHT AND FINISHED IT! {opponent} FALLS AT {game}!",
    ),
    "opponent_win": (
        "{challenger} PICKED THE GAME. {challenger} PICKED THE FIGHT. {opponent} PICKED UP THE WIN!",
        "{challenger} CHALLENGED {opponent} AT {game}... AND GOT SCHOOLED AT THEIR OWN GAME!",
        "BACKFIRE! {challenger} WROTE THE CHALLENGE. {opponent} WROTE THE OBITUARY. GAME OVER!",
    ),
    "tie": (
        "{challenger} AND {opponent} GO TOE-TO-TOE AT {game}... A DEAD HEAT!",
        "DOUBLE K.O.! {challenger} AND {opponent} REFUSE TO BLINK AT {game}!",
    ),
    "declined": (
        "YOU TALKED THE TALK... THEN BAWKED THE BAWK! {decliner} DECLINED {game}!",
        "BAWK! BAWK! BAWK! {decliner} FLEW THE COOP BEFORE {game}!",
        "THE CHICKEN HAS ENTERED THE CHAT! {decliner} DECLINED THE DUEL!",
    ),
    "no_response": (
        "BUK BUK BUK! {decliner} NEVER ANSWERED THE CALL TO {game}!",
        "{decliner}: LAST SEEN FLYING THE COOP! {game} AWAITS!",
    ),
    "challenger_ghost": (
        "{challenger} ISSUED THE CHALLENGE... THEN VANISHED! THE GHOST OF GAME NIGHT!",
        "{challenger} CALLED FOR {game} AND NEVER SHOWED! LAST SEEN TALKING TRASH.",
    ),
    "opponent_ghost": (
        "{opponent} ACCEPTED THE DUEL AT {game}... THEN WENT FULL GHOST!",
        "{opponent} VANISHED BEFORE {game}! LAST SEEN TALKING TRASH.",
    ),
    "both_no_show": (
        "DOUBLE K.O.! BUK BUK BUK! BOTH FIGHTERS FLEW THE COOP!",
        "TWO CONTENDERS. ZERO SCORES. {challenger} VS {opponent} AT {game}: THE CHICKENS HAVE TAKEN OVER!",
    ),
}

# Copy categories are not policy decisions. The backend must determine whether
# fair notice, acceptance, submission and verification justify each outcome.
def announcement(event_key, outcome, *, challenger, opponent, game, decliner=None,
                 challenger_score=None, opponent_score=None):
    if not event_key or outcome not in MESSAGES:
        raise ValueError("unknown outcome or empty event key")
    fields = {"challenger": challenger, "opponent": opponent,
              "game": game, "decliner": decliner}
    if not all(isinstance(fields[k], str) and fields[k].strip()
               for k in ("challenger", "opponent", "game")):
        raise ValueError("missing player or game")
    if outcome in ("declined", "no_response") and (
        decliner not in (challenger, opponent)
    ):
        raise ValueError("decliner must be a participant")
    if outcome in ("challenger_win", "opponent_win", "tie"):
        if any(type(s) is not int or s < 0
               for s in (challenger_score, opponent_score)):
            raise ValueError("verified scores required")
        if (outcome == "challenger_win" and challenger_score <= opponent_score or
            outcome == "opponent_win" and opponent_score <= challenger_score or
            outcome == "tie" and challenger_score != opponent_score):
            raise ValueError("scores contradict outcome")
    variants = MESSAGES[outcome]
    digest = hashlib.sha256((event_key + ":" + outcome).encode("utf-8")).digest()
    index = int.from_bytes(digest[:8], "big") % len(variants)
    body = variants[index].format(**fields)
    if outcome in ("challenger_win", "opponent_win", "tie"):
        body += f" {challenger}: {challenger_score:,} | {opponent}: {opponent_score:,}."
    return {"title": "⚔️ BIG DADDY'S ARCADE — DUEL UPDATE!",
            "body": body, "variant": index, "outcome": outcome}
