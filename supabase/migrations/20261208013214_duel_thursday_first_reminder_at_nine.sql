CREATE OR REPLACE FUNCTION arcade_private.duel_thursday_reminder_stage(p_created timestamptz,p_deadline timestamptz,p_now timestamptz)
RETURNS integer LANGUAGE sql STABLE SET search_path='' AS $fn$
 SELECT CASE
 WHEN (p_now AT TIME ZONE 'America/New_York')::time >= time '23:01' OR (p_now AT TIME ZONE 'America/New_York')::time < time '08:00' THEN NULL
 WHEN p_now>=p_deadline THEN CASE WHEN p_now<p_deadline+interval '24 hours' THEN 10000 END
 WHEN p_deadline-p_now<=interval '24 hours' AND (p_now AT TIME ZONE 'America/New_York')::time >=time '09:00' THEN
  10000+(SELECT min(s) FROM unnest(array[1080,360,180,60,30,15,5,2]) s WHERE p_deadline-p_now<=make_interval(mins=>s))
 WHEN (p_now AT TIME ZONE 'America/New_York')::date>(p_created AT TIME ZONE 'America/New_York')::date
  AND (p_now AT TIME ZONE 'America/New_York')::time >=time '09:00'
  AND (p_now AT TIME ZONE 'America/New_York')::time <time '10:00'
 THEN 20000+((p_deadline AT TIME ZONE 'America/New_York')::date-(p_now AT TIME ZONE 'America/New_York')::date)
 END
$fn$;
