CREATE OR REPLACE VIEW arcade_private.duel_achievement_candidates AS  WITH completed AS (
         SELECT d.id AS duel_id,
            d.challenger_player_id,
            d.opponent_player_id,
            d.game_name,
            e.occurred_at,
            e.challenger_score,
            e.opponent_score
           FROM (arcade_duels d
             JOIN arcade_duel_public_events e ON (((e.duel_id = d.id) AND (e.event_type = 'completed'::text))))
          WHERE ((d.status = 'resolved'::text) AND (((e.resolution_type = 'played'::text) AND (e.challenger_score IS NOT NULL) AND (e.opponent_score IS NOT NULL)) OR ((e.resolution_type = ANY (ARRAY['challenger_no_show'::text, 'opponent_no_show'::text, 'double_no_show'::text])) AND (EXISTS ( SELECT 1
                   FROM arcade_private.duel_cutoff_reviews r
                  WHERE ((r.duel_id = d.id) AND (r.resolution_type = e.resolution_type)))))))
        ), played AS (
         SELECT c.duel_id,
            c.challenger_player_id,
            c.opponent_player_id,
            c.game_name,
            c.occurred_at,
            c.challenger_score,
            c.opponent_score,
            v.player_id,
            v.rival_id,
            v.score,
            v.other_score,
            v.challenged,
            ((v.score IS NOT NULL) AND ((v.other_score IS NULL) OR (v.score > v.other_score))) AS won
           FROM (completed c
             CROSS JOIN LATERAL ( VALUES (c.challenger_player_id,c.opponent_player_id,c.challenger_score,c.opponent_score,false), (c.opponent_player_id,c.challenger_player_id,c.opponent_score,c.challenger_score,true)) v(player_id, rival_id, score, other_score, challenged))
        ), seq AS (
         SELECT p.duel_id,
            p.challenger_player_id,
            p.opponent_player_id,
            p.game_name,
            p.occurred_at,
            p.challenger_score,
            p.opponent_score,
            p.player_id,
            p.rival_id,
            p.score,
            p.other_score,
            p.challenged,
            p.won,
            count(*) FILTER (WHERE (p.score IS NOT NULL)) OVER w AS plays,
            count(*) FILTER (WHERE p.won) OVER w AS wins,
            count(*) FILTER (WHERE (NOT p.won)) OVER w AS breaks
           FROM played p
          WINDOW w AS (PARTITION BY p.player_id ORDER BY p.occurred_at, p.duel_id ROWS UNBOUNDED PRECEDING)
        ), streak AS (
         SELECT s.duel_id,
            s.challenger_player_id,
            s.opponent_player_id,
            s.game_name,
            s.occurred_at,
            s.challenger_score,
            s.opponent_score,
            s.player_id,
            s.rival_id,
            s.score,
            s.other_score,
            s.challenged,
            s.won,
            s.plays,
            s.wins,
            s.breaks,
            count(*) FILTER (WHERE s.won) OVER (PARTITION BY s.player_id, s.breaks ORDER BY s.occurred_at, s.duel_id ROWS UNBOUNDED PRECEDING) AS run
           FROM seq s
        ), candidates AS (
         SELECT d.challenger_player_id AS player_id,
            d.id AS duel_id,
            d.game_name,
            d.created_at AS occurred_at,
            'duel_issue'::text AS kind
           FROM (arcade_duels d
             JOIN arcade_duel_public_events e ON (((e.duel_id = d.id) AND (e.event_type = 'issued'::text))))
        UNION ALL
         SELECT d.challenger_player_id,
            d.id,
            d.game_name,
            d.created_at,
            'secret_frogger_management'::text AS text
           FROM ((arcade_duels d
             JOIN arcade_duel_public_events e ON (((e.duel_id = d.id) AND (e.event_type = 'issued'::text))))
             JOIN arcade_private.player_pass_players p ON ((p.id = d.opponent_player_id)))
          WHERE ((upper(TRIM(BOTH FROM p.iscored_handle)) = 'FO'::text) AND (d.game_id = 49992) AND (d.created_at >= '2026-12-06 17:55:42+00'::timestamp with time zone))
        UNION ALL
         SELECT p.id,
            d.id,
            d.game_name,
            COALESCE(e.live_scores_checked_at, e.occurred_at) AS "coalesce",
            'secret_frogger_management'::text AS text
           FROM ((arcade_duels d
             JOIN arcade_duel_public_events e ON (((e.duel_id = d.id) AND (e.event_type = 'accepted'::text))))
             JOIN arcade_private.player_pass_players p ON ((upper(TRIM(BOTH FROM p.iscored_handle)) = 'FO'::text)))
          WHERE ((d.game_id = 49992) AND (d.created_at >= '2026-12-06 17:55:42+00'::timestamp with time zone) AND (((p.id = d.challenger_player_id) AND e.challenger_locked_in) OR ((p.id = d.opponent_player_id) AND e.opponent_locked_in)))
        UNION ALL
         SELECT s.player_id,
            s.duel_id,
            s.game_name,
            s.occurred_at,
            'secret_frogger_management'::text AS text
           FROM ((streak s
             JOIN arcade_duels d ON ((d.id = s.duel_id)))
             JOIN arcade_private.player_pass_players p ON ((p.id = s.player_id)))
          WHERE ((upper(TRIM(BOTH FROM p.iscored_handle)) = 'FO'::text) AND (d.game_id = 49992) AND (d.created_at >= '2026-12-06 17:55:42+00'::timestamp with time zone) AND (s.score IS NOT NULL))
        UNION ALL
         SELECT s.player_id,
            s.duel_id,
            s.game_name,
            s.occurred_at,
            a.kind
           FROM (streak s
             CROSS JOIN LATERAL ( VALUES ('duel_answer'::text,(s.challenged AND (s.score IS NOT NULL))), ('duel_first_blood'::text,s.won), ('duel_roll'::text,(s.won AND (s.run >= 3))), ('duel_undefeated'::text,(s.won AND (s.run >= 5))), ('duel_five_wins'::text,(s.won AND (s.wins >= 5))), ('duel_25_wins'::text,(s.won AND (s.wins >= 25))), ('duel_50_wins'::text,(s.won AND (s.wins >= 50))), ('divine_god_of_war'::text,(s.won AND (s.wins >= 100))), ('duel_seasoned'::text,((s.score IS NOT NULL) AND (s.plays >= 10))), ('duel_25_plays'::text,((s.score IS NOT NULL) AND (s.plays >= 25))), ('duel_50_plays'::text,((s.score IS NOT NULL) AND (s.plays >= 50))), ('duel_wrong_guy'::text,(s.challenged AND s.won AND (s.other_score IS NOT NULL) AND (EXISTS ( SELECT 1
                           FROM arcade_private.duel_starting_bests b
                          WHERE ((b.duel_id = s.duel_id) AND (b.challenger_best > b.opponent_best)))))), ('duel_revenge'::text,(s.won AND (EXISTS ( SELECT 1
                           FROM played p
                          WHERE ((p.player_id = s.rival_id) AND (p.rival_id = s.player_id) AND p.won AND (p.score IS NOT NULL) AND (p.other_score IS NOT NULL) AND (p.occurred_at < s.occurred_at)))))), ('duel_chicken_no_more'::text,((s.score IS NOT NULL) AND (EXISTS ( SELECT 1
                           FROM arcade_private.duel_badge_history h
                          WHERE ((h.player_id = s.player_id) AND (h.badge = 'chicken'::text) AND (h.occurred_at < s.occurred_at) AND (NOT (EXISTS ( SELECT 1
                                   FROM arcade_private.duel_badge_revocations r
                                  WHERE ((r.duel_id = h.duel_id) AND (r.player_id = h.player_id) AND (r.badge = h.badge)))))))))), ('duel_ghost_return'::text,((s.score IS NOT NULL) AND (EXISTS ( SELECT 1
                           FROM arcade_private.duel_badge_history h
                          WHERE ((h.player_id = s.player_id) AND (h.badge = 'ghost'::text) AND (h.occurred_at < s.occurred_at) AND (NOT (EXISTS ( SELECT 1
                                   FROM arcade_private.duel_badge_revocations r
                                  WHERE ((r.duel_id = h.duel_id) AND (r.player_id = h.player_id) AND (r.badge = h.badge))))))))))) a(kind, eligible))
          WHERE a.eligible
        )
 SELECT DISTINCT ON (player_id, kind) player_id,
    kind,
    duel_id,
    game_name,
    occurred_at
   FROM candidates
  ORDER BY player_id, kind, occurred_at, duel_id;