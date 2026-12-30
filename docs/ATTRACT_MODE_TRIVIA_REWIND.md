# Attract Mode: Trivia Rewind

The trivia slide displays one of the seven completed Eastern calendar days on each pass, newest to oldest and then wraps. It remembers only the last shown date across idle sessions in the open app; no answer is stored persistently. The timing remains 15 seconds to guess and 9 seconds for the answer/fact. Days without attempts, disabled questions, duplicate questions, and any active/future assignment are omitted. If there is no safe history, the slide is skipped.

The service-role-only `arcade_trivia_closed_week()` RPC returns only completed-day prompts, answers, explanations and dates (not players, choices or bank data). It retains the original safety rule when the day's quiz is unassigned: an eligible older/unseen question must exist. Data expires at the next Eastern midnight. The existing `trivia-yesterday` edge endpoint accepts only the fixed `?range=week` extension, with the no-query previous-day route preserved for older clients. The client validates the full batch and expiry again before rendering or revealing. No attempts, notifications, trophies or score polling are added.

Browser regression covers rotation, restart, missing and invalid dates, duplicate days, active-day rejection, midnight expiry and the existing answer timing. Migration `20261230200111_trivia_attract_closed_week.sql`; edge function `trivia-yesterday`.
