-- Hourly UTC tick; the function enforces Tuesday 9 AM Eastern and bounded recovery.
select cron.schedule('arcade-trivia-weekly-hourly','0 * * * *',$$select arcade_private.trivia_weekly_tick(true);$$);
