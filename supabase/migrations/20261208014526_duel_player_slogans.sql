-- Player-owned Duel slogans; only completed results expose a snapshot.
CREATE TABLE arcade_private.duel_player_slogans (
 player_id uuid PRIMARY KEY REFERENCES arcade_private.player_pass_players(id),
 victory text NOT NULL DEFAULT '' CHECK (char_length(victory)<=80 AND victory !~ '[[:cntrl:]]'),
 defeat text NOT NULL DEFAULT '' CHECK (char_length(defeat)<=80 AND defeat !~ '[[:cntrl:]]')
);
ALTER TABLE arcade_private.duel_player_slogans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON arcade_private.duel_player_slogans FROM PUBLIC,anon,authenticated;
ALTER TABLE public.arcade_duel_public_events ADD COLUMN challenger_slogan text CHECK (char_length(challenger_slogan)<=80), ADD COLUMN opponent_slogan text CHECK (char_length(opponent_slogan)<=80);
GRANT SELECT(challenger_slogan,opponent_slogan) ON public.arcade_duel_public_events TO anon,authenticated;
CREATE FUNCTION public.arcade_my_duel_slogans(p_victory text DEFAULT NULL,p_defeat text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_player uuid; v_handle text; v_victory text; v_defeat text;
BEGIN
 SELECT d.player_id,p.iscored_handle INTO v_player,v_handle FROM arcade_private.player_pass_devices d
 JOIN arcade_private.player_pass_players p ON p.id=d.player_id
 WHERE d.auth_user_id=(SELECT auth.uid()) AND d.revoked_at IS NULL ORDER BY d.activated_at DESC LIMIT 1;
 IF v_player IS NULL THEN RAISE EXCEPTION 'Active Player Pass required' USING ERRCODE='42501'; END IF;
 IF p_victory IS NOT NULL OR p_defeat IS NOT NULL THEN
  IF p_victory IS NULL OR p_defeat IS NULL OR char_length(btrim(p_victory))>80 OR char_length(btrim(p_defeat))>80 OR p_victory ~ '[[:cntrl:]]' OR p_defeat ~ '[[:cntrl:]]' THEN
   RAISE EXCEPTION 'Slogans must be single-line text of up to 80 characters' USING ERRCODE='22023';
  END IF;
  INSERT INTO arcade_private.duel_player_slogans(player_id,victory,defeat) VALUES(v_player,btrim(p_victory),btrim(p_defeat))
  ON CONFLICT(player_id) DO UPDATE SET victory=excluded.victory,defeat=excluded.defeat;
 END IF;
 SELECT victory,defeat INTO v_victory,v_defeat FROM arcade_private.duel_player_slogans WHERE player_id=v_player;
 RETURN jsonb_build_object('player',v_handle,'victory',coalesce(v_victory,''),'defeat',coalesce(v_defeat,''));
END $fn$;
REVOKE ALL ON FUNCTION public.arcade_my_duel_slogans(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.arcade_my_duel_slogans(text,text) TO authenticated;
CREATE FUNCTION arcade_private.capture_duel_slogans() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
BEGIN
 NEW.challenger_slogan:=NULL; NEW.opponent_slogan:=NULL;
 IF NEW.event_type='completed' AND NEW.winner_name IS NOT NULL THEN
  SELECT nullif(CASE WHEN NEW.winner_name=NEW.challenger_name THEN a.victory ELSE a.defeat END,''),
         nullif(CASE WHEN NEW.winner_name=NEW.opponent_name THEN b.victory ELSE b.defeat END,'')
  INTO NEW.challenger_slogan,NEW.opponent_slogan
  FROM public.arcade_duels d LEFT JOIN arcade_private.duel_player_slogans a ON a.player_id=d.challenger_player_id
  LEFT JOIN arcade_private.duel_player_slogans b ON b.player_id=d.opponent_player_id WHERE d.id=NEW.duel_id;
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION arcade_private.capture_duel_slogans() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_duel_slogans BEFORE INSERT ON public.arcade_duel_public_events FOR EACH ROW EXECUTE FUNCTION arcade_private.capture_duel_slogans();
