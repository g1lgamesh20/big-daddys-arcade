#!/usr/bin/env bash
set -euo pipefail
# All previous production checks run on PRs. UI-only checks must not block
# a live score download; new releases run these before merge.
mode="${1:-all}"
case "$mode" in all|data) ;; *) echo "Invalid validation mode" >&2; exit 2;; esac
if [ "$mode" = all ]; then
  echo "Validating: node --check achievement-showcase.js"
  node --check achievement-showcase.js
  echo "Validating: node tools/test_achievement_display_audit.cjs"
  node tools/test_achievement_display_audit.cjs
  echo "Validating: node --check easter-egg.js"
  node --check easter-egg.js
  echo "Validating: node tools/test_leaderboard_badges.cjs"
  node tools/test_leaderboard_badges.cjs
  echo "Validating: node tools/test_performance_badges.cjs"
  node tools/test_performance_badges.cjs
  echo "Validating: node tools/test_advanced_player_stats.cjs"
  node tools/test_advanced_player_stats.cjs
  echo "Validating: node tools/test_game_marquee.js"
  node tools/test_game_marquee.js
  echo "Validating: node tools/test_marquee_update.js"
  node tools/test_marquee_update.js
  echo "Validating: node tools/test_olympic_hall_of_fame.cjs"
  node tools/test_olympic_hall_of_fame.cjs
fi
echo "Validating: python tools/test_points_history.py"
python tools/test_points_history.py
echo "Validating: python tools/test_player_game_stats.py"
python tools/test_player_game_stats.py
echo "Validating: python tools/test_import_game_logos.py"
python tools/test_import_game_logos.py
echo "Validating: python tools/pong_perfection.py --self-test"
python tools/pong_perfection.py --self-test
echo "Validating: python tools/test_game_eligibility.py"
python tools/test_game_eligibility.py
echo "Validating: python tools/test_score_rules.py"
python tools/test_score_rules.py
echo "Validating: python tools/test_medals.py"
python tools/test_medals.py
echo "Validating: python tools/test_golden_encore.py"
python tools/test_golden_encore.py
echo "Validating: python tools/test_gold_holder_history.py"
python tools/test_gold_holder_history.py
echo "Validating: python tools/test_gold_history_secret_preview.py"
python tools/test_gold_history_secret_preview.py
echo "Validating: python tools/test_daily_history.py"
python tools/test_daily_history.py
echo "Validating: python tools/test_iscored_fetch_retry.py"
python tools/test_iscored_fetch_retry.py
echo "Validating: python tools/test_refresh_health.py"
python tools/test_refresh_health.py
echo "Validating: python -m unittest discover -s tools -p 'test_secret*.py'"
python -m unittest discover -s tools -p 'test_secret*.py'
echo "Validating: python tools/test_back_from_the_dead_preview.py"
python tools/test_back_from_the_dead_preview.py
echo "Validating: python tools/test_never_give_up_preview.py"
python tools/test_never_give_up_preview.py
echo "Validating: python tools/test_just_in_time.py"
python tools/test_just_in_time.py
echo "Validating: python tools/test_treasure_hunter.py"
python tools/test_treasure_hunter.py
echo "Validating: python tools/test_photo_finish.py"
python tools/test_photo_finish.py
echo "Validating: python tools/test_double_trouble.py"
python tools/test_double_trouble.py
echo "Validating: python tools/test_king_for_a_day_activate.py"
python tools/test_king_for_a_day_activate.py
echo "Validating: python tools/test_back_from_the_dead_activate.py"
python tools/test_back_from_the_dead_activate.py
echo "Validating: python tools/test_never_give_up_activate.py"
python tools/test_never_give_up_activate.py
echo "Validating: python tools/test_personal_best_preview.py"
python tools/test_personal_best_preview.py
echo "Validating: python tools/test_personal_best_activate.py"
python tools/test_personal_best_activate.py
echo "Validating: python -m unittest discover -s tools -p 'test_monthly_finalization.py'"
python -m unittest discover -s tools -p 'test_monthly_finalization.py'
echo "Validating: python tools/test_easter_egg_sync.py"
python tools/test_easter_egg_sync.py
echo "Validating: python tools/test_social_trophy_sync.py"
python tools/test_social_trophy_sync.py
echo "Validating: python tools/test_thanksgiving_awards.py"
python tools/test_thanksgiving_awards.py
echo "Validating: python tools/test_seasonal_holiday_awards.py"
python tools/test_seasonal_holiday_awards.py
echo "Validating: python tools/test_olympic_awards.py"
python tools/test_olympic_awards.py
echo "Validating: python tools/test_holiday_legends_wave2.py"
python tools/test_holiday_legends_wave2.py
echo "PASS: refresh prerequisites ($mode)"
