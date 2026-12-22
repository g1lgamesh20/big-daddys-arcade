select cron.schedule('arcade-trivia-restock-hourly','15 * * * *',$$select arcade_private.trivia_restock_tick(true);$$);
