/* Big Daddy's Arcade — Hall of Achievements, Series One.
   Public, read-only discovery gallery. Never claims to award a trophy itself. */
(() => {
  'use strict';
  const dialog=document.getElementById('achievement-showcase-dialog');
  const open=document.getElementById('achievement-showcase-open');
  const close=document.getElementById('achievement-showcase-close');
  const select=document.getElementById('achievement-showcase-player');
  const filters=document.getElementById('achievement-showcase-filters');
  const gallery=document.getElementById('achievement-showcase-gallery');
  const summary=document.getElementById('achievement-showcase-summary');
  if(!dialog||!open||!close||!select||!filters||!gallery||!summary)return;

  const CATEGORIES=[
    {id:'divine',name:'💠 Divine Artifacts'},
    {id:'daily',name:'⚔️ Daily Challenge'},
    {id:'thursday',name:'🏆 Thursday Challenge'},
    {id:'monthly',name:'🌟 Game of the Month'},
    {id:'gold',name:'🥇 Gold Mastery'},
    {id:'social',name:'💬 Social Achievements'},
    {id:'moments',name:'📸 Epic Man Cave Moments'},
    {id:'holiday',name:'🗓️ Holiday Legends'},
    {id:'olympics',name:'🏛️ Arcade Olympics'},
    {id:'season',name:'🔥 Seasonal Achievements'},
    {id:'duel',name:'⚔️ Duel Achievements'},
    {id:'fight_club',name:'🥊 Fight Club'},
    {id:'trivia',name:'🧠 Daily Retro Trivia'},
    {id:'special',name:'❓ Special Achievements'},
    {id:'legacy',name:'🏛️ Legacy Achievements'},
  ];
  const entries=[];
  const add=(id,category,emoji,name,description,kind,threshold=0,status='live',note='')=>{
    entries.push({id,category,emoji,name,description,kind,threshold,status,note});
  };
  add('daily_champion','daily','🥇','Beat the Champion — Gold',
      'Beat the day’s locked starting champion score with a qualifying approved Daily Challenge score. Multiple players can win on the same day. This earns a Gold-level challenge trophy, not a second iScored Gold medal.',
      'daily_champion',0,'live','Requires a pre-event locked champion score. First place in iScored is separate.');
  add('thursday_champion','thursday','🏆','Thursday Champion',
      'Finish with the highest qualifying score for the Thursday Arcade Challenge.','thursday_champion');
  add('monthly_benchmark','monthly','🎯','Beat the Benchmark',
      'Exceed 75% of the featured game’s locked starting record with a qualifying approved score.',
      'monthly_benchmark',0,'live','The target is frozen at monthly launch. An exact tie does not beat it.');
  add('monthly_average','monthly','📊','Beat the Average',
      'Beat the arithmetic mean of the best qualifying approved score from each player in the finalized monthly competition.',
      'monthly_average',0,'live','Requires at least three distinct verified participants. Each player counts once; an exact tie with the average does not qualify.');
  for(const [place,name,emoji] of [[1,'Monthly Gold','🥇'],[2,'Monthly Silver','🥈'],[3,'Monthly Bronze','🥉']]){
    add('monthly_podium_'+place,'monthly',emoji,name,
      'Finish in '+(place===1?'first':place===2?'second':'third')+' place in the finalized Game of the Month. Tied players share a rank (1, 1, 3).',
      'monthly_podium',place,'live','Based on highest qualifying approved score per player, after the approval grace period.');
  }
  // Explicit, operator-approved display rarities. Award types and histories are unchanged.
  const APPROVED_RARITY=Object.freeze({
    "moments_submission:1":"common","moments_submission:5":"uncommon","moments_submission:15":"rare","moments_submission:30":"epic","moments_submission:60":"legendary",
    "divine_platinum":"divine",
    "divine_daily_500":"divine",
    "divine_daily_1000":"divine",
    "divine_godslayer":"divine",
    "divine_unbroken":"divine",
    "divine_golden_god":"divine",
    "divine_god_of_war":"divine",
    "divine_grandmaster":"divine",
    "divine_ascended":"divine",
    "divine_eternal_legion":"divine",
    "divine_father_time":"divine",
    "divine_celestial_calendar":"divine",
    "divine_final_form":"divine",
    ...Object.fromEntries(window.arcadeDuelAchievementCatalog.map(x=>[x[0],x[4]])),
    ...Object.fromEntries((window.arcadeTriviaAchievementCatalog||[]).map(x=>[x[0],x[4]])),
    "olympic_champion": "legendary",
    "olympic_silver": "epic",
    "olympic_bronze": "rare",
    "olympic_trifecta": "legendary",
    "olympic_defender": "legendary",
    "olympic_dynasty": "legendary",
    "olympic_untouchable": "legendary",
    "olympic_silent_assassin": "legendary",
    "olympic_clean_sweep": "legendary",
    "olympic_perfectionist": "epic",
    "olympic_sudden_death": "rare",
    "olympic_comeback": "epic",
    "olympic_marksman": "legendary",
    "olympic_zero_to_hero": "legendary",
    "olympic_redemption": "epic",
    "olympic_founding": "legacy",
    "legacy_road_trip_2026": "legacy",
    "legacy_trophy_hunter_of_the_year":"legacy",
    "legacy_season_runner_up":"legacy",
    "legacy_season_bronze":"legacy",
    "season_hunt_begins":"common",
    "season_points_25":"uncommon",
    "season_points_50":"rare",
    "season_points_100":"epic",
    "season_points_250":"legendary",
    "season_all_year_long":"legendary",
    "season_defending_champion":"legendary",
    "season_dynasty":"legendary",
    "divine_season_master_of_ages":"divine",
    "legacy_christmas_fellowship_2026":"legacy",
    "legacy_fight_club_2026":"legacy",
    "fight_club_second_wind":"common",
    "fight_club_participation":"common",
    "fight_club_participation_5":"common",
    "fight_club_participation_10":"uncommon",
    "fight_club_participation_15":"rare",
    "fight_club_participation_25":"legendary",
    "fight_club_participation_50":"divine",
    "fight_club_streak_3":"uncommon",
    "fight_club_streak_5":"rare",
    "fight_club_streak_10":"epic",
    "fight_club_streak_20":"divine",
    "fight_club_victory":"rare",
    "fight_club_victory_3":"uncommon",
    "fight_club_victory_5":"rare",
    "fight_club_victory_10":"epic",
    "fight_club_victory_25":"divine",
    "olympic_ironman": "legendary",
    "olympic_eternal": "legendary",
    "olympic_stinky": "common",
    "olympic_adequacy": "common",
    "olympic_wooden": "rare",
    "olympic_toilets": "epic",
    "olympic_bottom_dweller": "rare",
    "daily_champion": "epic",
    "monthly_benchmark": "epic",
    "monthly_podium_2": "epic",
    "daily_participation:25": "epic",
    "thursday_participation:10": "epic",
    "monthly_participation:12": "epic",
    "monthly_participation:24": "epic",
    "daily_streak:7": "rare",
    "thursday_streak:5": "epic",
    "monthly_streak:6": "epic",
    "daily_champion_mastery:10": "legendary",
    "golden_encore:5": "epic",
    "personal_best_milestone:10": "epic",
    "social_trash_talk:50": "epic",
    "social_give_props:50": "epic",
    "holiday_milestone:25": "epic",
    "arcade_olympics_milestone:5": "epic",
    "secret_high_five": "epic",
    "secret_everyday_hero": "epic",
    "secret_pong_perfection": "epic",
    "secret_photo_finish": "epic",
    "secret_arcade_hopper": "epic",
    "thursday_champion": "legendary",
    "monthly_podium_1": "legendary",
    "daily_participation:50": "legendary",
    "thursday_participation:25": "legendary",
    "monthly_participation:36": "legendary",
    "monthly_participation:60": "legendary",
    "daily_streak:14": "epic",
    "daily_champion_mastery:25": "legendary",
    "daily_champion_mastery:50": "legendary",
    "daily_champion_mastery:100": "legendary",
    "golden_encore:10": "legendary",
    "never_give_up": "legendary",
    "social_trash_talk:100": "legendary",
    "social_give_props:100": "legendary",
    "holiday_milestone:50": "legendary",
    "holiday_milestone:100": "legendary",
    "holiday_grand_slam": "legendary",
    "arcade_olympics_milestone:10": "legendary",
    "secret_back_from_the_dead": "legendary",
    "secret_double_trouble": "legendary",
    "secret_just_in_time": "legendary",
    "monthly_average": "rare",
    "monthly_podium_3": "rare",
    "daily_participation:10": "rare",
    "thursday_participation:5": "rare",
    "monthly_participation:6": "rare",
    "daily_streak:3": "common",
    "daily_streak:21": "legendary",
    "daily_streak:30": "legendary",
    "thursday_streak:3": "rare",
    "monthly_streak:3": "rare",
    "daily_champion_mastery:5": "epic",
    "golden_encore:1": "rare",
    "personal_best_milestone:5": "rare",
    "social_trash_talk:10": "rare",
    "social_trash_talk:25": "rare",
    "social_give_props:10": "rare",
    "social_give_props:25": "rare",
    "holiday_mar10": "rare",
    "holiday_may_the_fourth": "rare",
    "holiday_star_trek": "rare",
    "holiday_milestone:10": "rare",
    "arcade_olympics_milestone:3": "rare",
    "easter_egg": "rare",
    "secret_night_owl": "rare",
    "secret_king_for_a_day": "rare",
    "secret_treasure_hunter": "rare",
    "daily_participation:5": "common",
    "thursday_participation:3": "common",
    "monthly_participation:3": "common",
    "personal_best_milestone:1": "common",
    "social_trash_talk:1": "common",
    "social_trash_talk:5": "common",
    "social_give_props:1": "common",
    "social_give_props:5": "common",
    "holiday_thanksgiving": "common",
    "holiday_christmas": "common",
    "holiday_birthday": "common",
    "holiday_birthday_milestone_3": "rare",
    "holiday_birthday_milestone_5": "epic",
    "holiday_birthday_milestone_10": "legendary",
    "holiday_birthday_milestone_20": "divine",
    "holiday_birthday_streak_3": "rare",
    "holiday_birthday_streak_5": "epic",
    "holiday_birthday_streak_10": "legendary",
    "holiday_birthday_streak_20": "divine",
    "holiday_new_years_day": "common",
    "holiday_valentines": "common",
    "holiday_st_patricks": "common",
    "holiday_easter": "common",
    "holiday_independence": "common",
    "holiday_columbus": "common",
    "holiday_halloween": "common",
    "holiday_video_games": "common",
    "holiday_fathers": "common",
    "holiday_friday_13": "common",
    "holiday_milestone:5": "common",
    "arcade_olympics_participation": "common",
    "secret_props_machine": "common"
  });
  const daily=[[5,'Getting Started'],[10,'Dedicated Challenger'],[25,'Champion Chaser'],[50,'Never Back Down']];
  const thursday=[[3,'Thursday Regular'],[5,'Thursday Devotee'],[10,'Thursday Veteran'],[25,'Thursday Legend']];
  const monthly=[[3,'Monthly Challenger'],[6,'Half-Year Hero'],[12,'Year-Round Legend'],[24,'Two-Year Titan'],[36,'Three-Year Legend'],[60,'Five-Year Immortal']];
  for(const [kind,items,emoji,label] of [
    ['daily',daily,'🎮','different Daily Challenges'],
    ['thursday',thursday,'🏆','different Thursday Challenges'],
    ['monthly',monthly,'🌟','different monthly competitions']]){
    for(const [threshold,name] of items)
      add(kind+'_participation:'+threshold,kind,emoji,name,
          'Participate in '+threshold+' '+label+' with qualifying approved scores. Earlier milestones remain earned.',
          kind+'_participation',threshold);
  }
  for(const [kind,items,label] of [
    ['daily',[[3,'Three-Day Streak'],[7,'Seven-Day Streak'],[14,'Two-Week Streak'],[21,'Three-Week Streak'],[30,'Thirty-Day Streak']],'Daily Challenge days'],
    ['thursday',[[3,'Three-Thursday Streak'],[5,'Five-Thursday Streak']],'Thursdays'],
    ['monthly',[[3,'Three-Month Streak'],[6,'Six-Month Streak']],'months']]){
    for(const [threshold,name] of items)
      add(kind+'_streak:'+threshold,kind,'🔥',name,
          'Participate in '+threshold+' consecutive '+label+'. Streaks count verified challenge events, not approval dates.',
          kind+'_streak',threshold);
  }
  for(const [threshold,name,emoji] of [[5,'Champion Slayer','⚔️'],[10,'Champion Hunter','🔥'],[25,'Champion Crusher','👑'],[50,'Legend of Champions','🏆'],[100,'The Unstoppable','💎']])
    add('daily_champion_mastery:'+threshold,'gold',emoji,name,
        'Defeat the locked starting Daily Champion on '+threshold+' different Eastern calendar days with qualifying approved scores. Earlier milestones remain earned.',
        'daily_champion_mastery',threshold);
  for(const [threshold,name,emoji] of [[1,'Golden Encore','🥇'],[5,'Gold Rush','🔥'],[10,'Untouchable','👑']])
    add('golden_encore:'+threshold,'gold',emoji,name,
        'Improve an already-held Gold-leading score on '+threshold+' qualifying occasion'+(threshold===1?'':'s')+'. First-time Gold does not count.',
        'golden_encore',threshold);
  for(const [threshold,name,emoji] of [[1,'Personal Best!','📈'],[5,'Personal Best! x5','🌟'],[10,'Personal Best! x10','💎']])
    add('personal_best_milestone:'+threshold,'gold',emoji,name,
      'Earn '+threshold+' verified score improvement'+(threshold===1?'':'s')+' on your own previous approved scores. Only post-November 20, 2026 evidence counts.',
      'personal_best_milestone',threshold,'live',
      'Each improvement must be a new approved score strictly higher than your earlier recorded best for that game.');
  add("fight_club_second_wind",'fight_club',"🥊","Second Wind","“I didn’t hear no bell!” Participate in your first completed Fight Club bonus round.","fight_club_second_wind");
  add("fight_club_participation",'fight_club',"🥊","Fight Club Initiate","Participate in 1 completed Fight Club event.","fight_club_participation");
  add("fight_club_participation_5",'fight_club',"👊","Bare Knuckle Brawler","Participate in 5 completed Fight Club events.","fight_club_participation_5");
  add("fight_club_participation_10",'fight_club',"🥉","Underground Warrior","Participate in 10 completed Fight Club events.","fight_club_participation_10");
  add("fight_club_participation_15",'fight_club',"🥈","Fight Club Veteran","Participate in 15 completed Fight Club events.","fight_club_participation_15");
  add("fight_club_participation_25",'fight_club',"🥇","Underground Legend","Participate in 25 completed Fight Club events.","fight_club_participation_25");
  add("fight_club_participation_50",'divine',"💎","Immortal Fighter","Participate in 50 completed Fight Club events.","fight_club_participation_50");
  add("fight_club_streak_3",'fight_club',"🔥","Always Ready","Participate in 3 consecutive completed Fight Club events across calendar years.","fight_club_streak_3");
  add("fight_club_streak_5",'fight_club',"⚔️","Never Back Down","Participate in 5 consecutive completed Fight Club events across calendar years.","fight_club_streak_5");
  add("fight_club_streak_10",'fight_club',"🛡️","The Unbreakable","Participate in 10 consecutive completed Fight Club events across calendar years.","fight_club_streak_10");
  add("fight_club_streak_20",'divine',"👑","Fight Club Faithful","Participate in 20 consecutive completed Fight Club events across calendar years.","fight_club_streak_20");
  add("fight_club_victory",'fight_club',"🏆","Fight Club Champion","Win 1 Fight Club event, individually or as a team.","fight_club_victory");
  add("fight_club_victory_3",'fight_club',"🥉","Street Warrior","Win 3 Fight Club events, individually or as a team.","fight_club_victory_3");
  add("fight_club_victory_5",'fight_club',"🥈","King of the Underground","Win 5 Fight Club events, individually or as a team.","fight_club_victory_5");
  add("fight_club_victory_10",'fight_club',"🥇","Fight Club Dominator","Win 10 Fight Club events, individually or as a team.","fight_club_victory_10");
  add("fight_club_victory_25",'divine',"💎","The Final Boss","Win 25 Fight Club events, individually or as a team.","fight_club_victory_25");
  add('legacy_christmas_fellowship_2026','legacy','🎄','Christmas Fellowship 2026','“Gay happy meetings” — Attend Big Daddy’s Arcade Christmas Fellowship on December 17, 2026, celebrating another year of gaming, friendship and fellowship. No competition required.','legacy_christmas_fellowship_2026',0,'live','One-time operator-confirmed attendance.');
  add('legacy_fight_club_2026','legacy','🧼','The Original Eight-Bit Brawlers','You were there when Fight Club first opened.','legacy_fight_club_2026',0,'live','Historical exclusive: attend the official December 17, 2026 debut.');
  add('never_give_up','special','💪','NEVER GIVE UP!',
      'Make five distinct verified unsuccessful score submissions on the same game, then take Gold (#1) with a new verified score.',
      'never_give_up',0,'live',
      'One trophy per player lifetime. Requires an observed Gold takeover and five earlier approved attempts below the previous Gold score.');
  // Social trophies use the prospective server-recorded social event audit.
  // Self-entered initials are not authenticated identity; never award in the browser.
  const socialMilestones=[
    [1,'Trash Talk Rookie','Props Giver'],
    [5,'Trash Talk Regular','Hi 5!'],
    [10,'Trash Talk Veteran','Good Sport'],
    [25,'Trash Talk Legend','Hype Squad'],
    [50,'Master of Banter','Community Champion'],
    [100,'Arcade Mouthpiece','Props Legend']
  ];
  for(const [credits,talkName,propsName] of socialMilestones){
    for(const [kind,name,emoji,description] of [
      ['trash_talk',talkName,'💬','Post qualifying Say Something comments or Trash Talk All messages'],
      ['give_props',propsName,'🪙',"Give any qualifying reaction (positive or negative) to another player's score or message"]
    ]){
      add('social_'+kind+':'+credits,'social',emoji,name,
        description+' '+credits+' time'+(credits===1?'':'s')+'. Up to three qualifying '+(kind==='give_props'?'reactions':'posts')+' per player per Eastern calendar day count toward this milestone.'+(kind==='give_props'?' Self-props never count, and each score or message can count only once per day.':''),
        'social_'+kind,credits,'live',
        'Prospective server-recorded activity; player initials are self-entered. Historical posts do not automatically unlock trophies.');
    }
  }
  for(const [credits,name,emoji] of [[1,'For the Record','📸'],[5,'Remember When?','🖼️'],[15,'The Storyteller','📖'],[30,'Keeper of the Lore','📜'],[60,'Man Cave Historian','🏛️']]){
    add('moments_submission:'+credits,'moments',emoji,name,'Share '+credits+' distinct Epic Man Cave Moment'+(credits===1?'':'s')+'. Up to five per Eastern submission day count.','moments_submission',credits,'live','Verified Player Pass posts. Editing or duplicating a Moment does not add credit.');
  }
  add('easter_egg','special','🥚','Easter Egg',"It's a Secret to Everybody.",'easter_egg',0,
      'live','Secret discovery achievement. Unlocking mechanism is not displayed.');
  add('holiday_birthday','holiday','🎂','BIRTHDAY BONUS!',
      'Level up in real life! Submit any approved arcade score on your own birthday (Eastern time).',
      'holiday_birthday',0,'live','One lifetime trophy per player. Your original birthday submission counts even if approved afterward.');
  add('holiday_birthday_milestone_3','holiday','🎈','PARTY ANIMAL','Submit an approved arcade score on 3 birthdays.','holiday_birthday_milestone_3',0,'live','One lifetime trophy. Each birthday counts once; original Eastern submission date applies.');
  add('holiday_birthday_milestone_5','holiday','🎁','THE GIFT OF GAMING','Submit an approved arcade score on 5 birthdays.','holiday_birthday_milestone_5',0,'live','One lifetime trophy. Each birthday counts once; original Eastern submission date applies.');
  add('holiday_birthday_milestone_10','holiday','🕯️','STILL GOT GAME!','Submit an approved arcade score on 10 birthdays.','holiday_birthday_milestone_10',0,'live','One lifetime trophy. Each birthday counts once; original Eastern submission date applies.');
  add('holiday_birthday_milestone_20','divine','♾️','FOREVER YOUNG','Submit an approved arcade score on 20 birthdays.','holiday_birthday_milestone_20',0,'live','One lifetime trophy. Each birthday counts once; original Eastern submission date applies.');
  add('holiday_birthday_streak_3','holiday','🥳','BIRTHDAY TRADITION','Submit an approved arcade score on 3 consecutive birthdays.','holiday_birthday_streak_3',0,'live','One lifetime trophy. Each birthday counts once; original Eastern submission date applies.');
  add('holiday_birthday_streak_5','holiday','🔥','THE BIRTHDAY RITUAL','Submit an approved arcade score on 5 consecutive birthdays.','holiday_birthday_streak_5',0,'live','One lifetime trophy. Each birthday counts once; original Eastern submission date applies.');
  add('holiday_birthday_streak_10','holiday','👑','AGELESS LEGEND','Submit an approved arcade score on 10 consecutive birthdays.','holiday_birthday_streak_10',0,'live','One lifetime trophy. Each birthday counts once; original Eastern submission date applies.');
  add('holiday_birthday_streak_20','divine','💎','IMMORTAL GAMER','Submit an approved arcade score on 20 consecutive birthdays.','holiday_birthday_streak_20',0,'live','One lifetime trophy. Each birthday counts once; original Eastern submission date applies.');
  add('holiday_thanksgiving','holiday','🦃','TURKEY DAY GAMER',
      "Pass the stuffing. I'm going for the high score! Submit an approved arcade score on Thanksgiving Day (Eastern time).",
      'holiday_thanksgiving',0,'live',
      'One lifetime trophy per player. Any approved score qualifies; no personal best required. An original Thanksgiving submission counts even if approved afterward.');

  add('holiday_christmas','holiday','🎅',"SANTA'S HIGH SCORE HELPER",
      'All I want for Christmas is GOLD! Submit any approved arcade score on Christmas Eve or Christmas Day (December 24–25, Eastern time).',
      'holiday_christmas',0,'live','One lifetime trophy for either day, not two trophies. Christmas Eve and Christmas Day submissions count even when approved afterward.');
  add('holiday_new_years_day','holiday','🎆','NEW YEAR, NEW HIGH SCORE!',
      'Ring in the new year with an arcade score! Submit any approved arcade score on New Year’s Eve or New Year’s Day (December 31–January 1, Eastern time).',
      'holiday_new_years_day',0,'live','One lifetime trophy for either day, not two trophies. Original submission date counts even when approved afterward.');
  add('holiday_mar10','holiday','🍄','MAR10 DAY HERO',
      'Celebrate Mario Day on March 10 with a qualifying approved score on a Mario game!',
      'holiday_mar10',0,'live','Eligible games: Donkey Kong, Donkey Kong (Japan), Donkey Kong Jr., Dr. Mario, Mario Bros., Super Mario Bros., Super Mario Bros. 3 and Super Mario 1-1 Speed Run.');
  add('holiday_may_the_fourth','holiday','🌌','MAY THE FOURTH BE WITH YOU!',
      'Celebrate May the 4th with an approved high score on a Star Wars arcade game.',
      'holiday_may_the_fourth',0,'live','Eligible games: Star Wars, The Empire Strikes Back, Return of the Jedi, and Sega Star Wars Trilogy. One lifetime trophy.');

  // Holiday Legends Wave 2 — verified approved-score submissions; one lifetime
  // individual holiday badge, repeated calendar-year occasions count to milestones.
  for(const [kind,emoji,name,date,detail] of [
    ['holiday_valentines','💘','LOVE AT FIRST BYTE','February 14','Any approved arcade score.'],
    ['holiday_st_patricks','☘️','LUCK OF THE ARCADE','March 17','Any approved arcade score.'],
    ['holiday_easter','🐰','EGG-STRA LIFE!','Easter Sunday (varies)','Any approved arcade score.'],
    ['holiday_independence','🇺🇸','RED, WHITE & HIGH SCORE!','July 4','Any approved arcade score.'],
    ['holiday_columbus','🧭','THE HIGH SCORE EXPLORER','Columbus Day (second Monday in October)','Any approved arcade score.'],
    ['holiday_halloween','🎃','MONSTER MASHER','October 31','Any approved arcade score.'],
    ['holiday_video_games','🕹️','BORN TO GAME!','September 12','Any approved arcade score.'],
    ['holiday_star_trek','🖖','LIVE LONG AND HIGH SCORE!','Star Trek Day, September 8','Only Star Trek (iScored 50056) or Star Trek: The Next Generation (iScored 50055).'],
    ['holiday_fathers','👨','DAD\'S GOT GAME!','Father\'s Day (third Sunday in June)','Any approved arcade score.'],
    ['holiday_friday_13','😱','UNLUCKY FOR SOME!','Every Friday the 13th','Any approved arcade score.']
  ]) add(kind,'holiday',emoji,name,'Play on '+date+'. '+detail,
      kind,0,'live','Lifetime trophy from post-fix approved score submission; Eastern calendar date applies.');
  for(const [days,name,emoji] of [
    [5,'THE HOLIDAY REGULAR','📅'],[10,'HOLIDAY WARRIOR','🎊'],
    [25,'HOLIDAY HERO','🥉'],[50,'HOLIDAY SUPERSTAR','🥈'],
    [100,'THE HOLIDAY IMMORTAL','🥇']
  ]) add('holiday_milestone:'+days,'holiday',emoji,name,
      'Play on '+days+' distinct eligible Holiday Legends occasions across years. Each holiday counts once per annual occurrence; each Friday the 13th may count independently. A single score can earn other eligible trophies too.',
      'holiday_milestone',days,'live','Calendar-aware lifetime progress. Holiday Eve/Day windows count as one event. Birthdays count; April Fools and Olympics do not count.');
  add('holiday_grand_slam','holiday','👑','HOLIDAY GRAND SLAM!',
      'Complete all designated Holiday Legends event types in the same calendar year. Friday the 13th requires one appearance that year. Repeatable by qualifying year.',
      'holiday_grand_slam',0,'live','Awarded after the calendar year ends; New Year’s Eve credits the following New Year celebration.');
  add('arcade_olympics_participation','olympics','🎖️','ARCADE OLYMPIAN',
      'Participate in the official Arcade Olympics or earn a qualifying approved score on Holy Thursday. One participation record per year.',
      'arcade_olympics_participation',0,'live','Annual participation only. Five-game competition rankings are tallied separately.');
  for(const [years,name,emoji] of [[3,'OLYMPIC VETERAN','🏛️'],
                                  [5,'OLYMPIC LEGEND','🔥'],[10,'OLYMPIC IMMORTAL','👑']])
    add('arcade_olympics_milestone:'+years,'olympics',emoji,name,
        'Earn verified Olympic participation credit in '+years+' different year'+(years===1?'':'s')+'.',
        'arcade_olympics_milestone',years,'live','Stackable milestones; one participation credit per year.');

  add("olympic_champion",'olympics',"🥇","Olympic Champion","Win overall Olympic gold.","olympic_champion",0,'live','Official finalized Olympic results.');
  add("olympic_silver",'olympics',"🥈","Silver Surfer","Win overall Olympic silver.","olympic_silver",0,'live','Official finalized Olympic results.');
  add("olympic_bronze",'olympics',"🥉","Bronze Bomber","Win overall Olympic bronze.","olympic_bronze",0,'live','Official finalized Olympic results.');
  add("olympic_trifecta",'olympics',"🌈","Olympic Trifecta","Earn all three overall medal colors.","olympic_trifecta",0,'live','Official finalized Olympic results.');
  add("olympic_defender",'olympics',"🛡️","Supreme Defender","Win gold two consecutive years.","olympic_defender",0,'live','Official finalized Olympic results.');
  add("olympic_dynasty",'olympics',"👑","Golden Dynasty","Win gold three consecutive years.","olympic_dynasty",0,'live','Official finalized Olympic results.');
  add("olympic_untouchable",'olympics',"💎","The Untouchable","Reach the podium ten consecutive years.","olympic_untouchable",0,'live','Official finalized Olympic results.');
  add("olympic_silent_assassin",'olympics',"🥷","The Silent Assassin","Win overall gold without winning an individual event.","olympic_silent_assassin",0,'live','Official finalized Olympic results.');
  add("olympic_clean_sweep",'olympics',"🧹","Clean Sweep","Win all five individual events.","olympic_clean_sweep",0,'live','Official finalized Olympic results.');
  add("olympic_perfectionist",'olympics',"🎯","The Perfectionist","Place in the top three in all five events.","olympic_perfectionist",0,'live','Official finalized Olympic results.');
  add("olympic_sudden_death",'olympics',"⚡","Sudden Death","Win a documented sudden-death tiebreaker.","olympic_sudden_death",0,'live','Official finalized Olympic results.');
  add("olympic_comeback",'olympics',"🔥","Comeback Kid","Be in last place after two events and finish on the podium.","olympic_comeback",0,'live','Official finalized Olympic results.');
  add("olympic_marksman",'olympics',"🏹","Olympic Marksman","Win an individual event in five different Olympics.","olympic_marksman",0,'live','Official finalized Olympic results.');
  add("olympic_zero_to_hero",'olympics',"🚀","From Zero to Hero","Finish last one year and win gold the next year.","olympic_zero_to_hero",0,'live','Official finalized Olympic results.');
  add("olympic_redemption",'olympics',"🐦‍🔥","Redemption","Finish last one year and earn a medal the next year.","olympic_redemption",0,'live','Official finalized Olympic results.');
  add("olympic_founding",'legacy',"🏛️","Founding Olympian","Participate in the inaugural 2015 Olympics.","olympic_founding",0,'live','Historical exclusive. Legacy trophies do not count toward normal achievement completion.');
  add("olympic_ironman",'olympics',"💪","Olympic Ironman","Participate in ten consecutive Olympics.","olympic_ironman",0,'live','Official finalized Olympic results.');
  add("olympic_eternal",'olympics',"♾️","Eternal Olympian","Participate in 15 consecutive Arcade Olympics.","olympic_eternal",0,'live','Previously earned Eternal Olympian trophies are honored under the original requirements.');
  add("olympic_stinky",'olympics',"💩","Stinky Olympian","Finish last overall.","olympic_stinky",0,'live','Official finalized Olympic results.');
  add("olympic_adequacy",'olympics',"🥔","Captain Adequacy","Finish exactly in the middle of an odd-sized field.","olympic_adequacy",0,'live','Official finalized Olympic results.');
  add("olympic_wooden",'olympics',"🪵","The Wooden Medal","Finish fourth overall.","olympic_wooden",0,'live','Official finalized Olympic results.');
  add("olympic_toilets",'olympics',"🚽","Destroyer of Toilets","Finish last in all five individual events.","olympic_toilets",0,'live','Official finalized Olympic results.');
  add("olympic_bottom_dweller",'olympics',"🧲","The Bottom Dweller","Finish last overall in two consecutive Olympics.","olympic_bottom_dweller",0,'live','Official finalized Olympic results.');

  // Wave 2 secret trophies: catalog-only until trustworthy immutable score
  // submission/record-history evidence is available. Never infer from current rank.
  const secretWave2=[
    ['high_five','🖐️','HIGH FIVE!','Five different games. One legendary day. HIGH FIVE!'],
    ['night_owl','🦉','NIGHT OWL','Legends never sleep.'],
    ['back_from_the_dead','🔥','BACK FROM THE DEAD','You thought I was finished?'],
    ['double_trouble','🎮','DOUBLE TROUBLE','Two games. Two crowns. One legend.'],
    ['photo_finish','🎯','PHOTO FINISH','Missed it by THAT much!'],
    ['king_for_a_day','👑','KING FOR A DAY','Enjoy the view while it lasts.'],
    ['treasure_hunter','💎','TREASURE HUNTER','Nobody saw that coming.'],
    ['arcade_hopper','🕹️','ARCADE HOPPER',"Can't pick a favorite!"],
    ['just_in_time','⏰','JUST IN TIME','Talk about cutting it close!']
  ];
  secretWave2.push(['pong_perfection','🏓','PONG PERFECTION','Not a single point got past you!']);
  secretWave2.push(['props_machine','🙌','PROPS MACHINE!','Three cheers in one day!']);
  for(const [id,emoji,name,description] of secretWave2){
    const activated=['high_five','night_owl','arcade_hopper','back_from_the_dead','king_for_a_day','double_trouble','photo_finish','treasure_hunter','just_in_time','props_machine','pong_perfection'].includes(id);
    add('secret_'+id,'special',emoji,name,description,'secret_'+id,0,
      activated?'live':'planned',
      activated?(id==='props_machine'?'Server-recorded social achievement; unlocks automatically when earned.':'Verified approved-score achievement; unlocks automatically when earned.'):
      'Hidden Wave 2 trophy. Awaiting verified historical evidence before automatic issuance.');
  }

  add('secret_everyday_hero','special','🦸','Everyday Hero','Not all heroes wear capes.','secret_everyday_hero',0,'live','Verified permanent secret trophy.');
  for(const [id,emoji,name,description] of window.arcadeDuelAchievementCatalog)add(id,'duel',emoji,name,description,id);
  for(const [id,emoji,name,description,rarity,retired] of (window.arcadeTriviaAchievementCatalog||[])){
    const participation=/^trivia_(attendance|participation|year|birthday)/.test(id);
    const note=retired?'Retired requirement; previously verified awards remain permanent.':id==='trivia_year_platinum'?'Earn 5 distinct yearly awards. Each year is credited only once.':participation?'Official submitted answers count, even if incorrect. Missed days and timeouts do not count.':'Incorrect answers, missed days and timeouts break a correct-answer streak.';
    add(id,rarity==='divine'?'divine':'trivia',emoji,name,description,id,0,retired?'retired':'live',note);
  }
  // Validate the full catalog after every achievement has been registered.
  add("divine_platinum",'divine',"💠","The Divine Platinum","Unlock every obtainable non-Divine achievement in the main collection. Legacy and separate Seasonal trophies are excluded.","divine_platinum",0,'live',"Permanent verified Divine Artifact.");
  add("divine_daily_500",'divine',"☀️","The Eternal Challenger","Participate in 500 different verified Daily Challenges.","divine_daily_500",500,'live',"Permanent verified Divine Artifact.");
  add("divine_daily_1000",'divine',"🌌","The Immortal Challenger","Participate in 1,000 different verified Daily Challenges.","divine_daily_1000",1000,'live',"Permanent verified Divine Artifact.");
  add("divine_godslayer",'divine',"⚡","The Godslayer","Defeat 500 Daily Champions.","divine_godslayer",500,'live',"Permanent verified Divine Artifact.");
  add("divine_unbroken",'divine',"🔥","Unbroken","Participate in 365 consecutive verified Daily Challenges.","divine_unbroken",365,'live',"Permanent verified Divine Artifact.");
  add("divine_golden_god",'divine',"👑","The Golden God","Simultaneously hold first place on 100 different arcade games.","divine_golden_god",100,'live',"Permanent verified Divine Artifact.");
  add("divine_god_of_war",'divine',"⚔️","The God of War","Win 100 Duels.","divine_god_of_war",100,'live',"Permanent verified Divine Artifact.");
  add("divine_grandmaster",'divine',"🎮","The Grandmaster","Submit verified scores on every eligible game in the arcade.","divine_grandmaster",0,'live',"Permanent verified Divine Artifact.");
  add("divine_ascended",'divine',"🏛️","The Ascended Olympian","Win overall Olympic Gold in five different years.","divine_ascended",5,'live',"Permanent verified Divine Artifact.");
  add("divine_eternal_legion",'divine',"🌍","The Eternal Legion","Participate in 250 different Thursday Challenges.","divine_eternal_legion",250,'live',"Permanent verified Divine Artifact.");
  add("divine_father_time",'divine',"🕰️","Father Time","Submit verified scores on 1,000 distinct calendar days.","divine_father_time",1000,'live',"Permanent verified Divine Artifact.");
  add("divine_celestial_calendar",'divine',"🎆","The Celestial Calendar","Earn the Holiday Grand Slam in five different years.","divine_celestial_calendar",5,'live',"Permanent verified Divine Artifact.");
  add("divine_final_form",'divine',"💎","The Final Form","Unlock every Legendary achievement in the main collection. Separate Seasonal trophies are excluded.","divine_final_form",0,'live',"Permanent verified Divine Artifact.");
  add("legacy_road_trip_2026",'legacy',"🚐","Arcade Road Trip 2026","Legends take the show on the road. Attend the 2026 Arcade Road Trip.","legacy_road_trip_2026",0,'live','Historical exclusive. Legacy trophies do not count toward normal achievement completion.');
  const seasonNote='Earn once per calendar year from verified Season results, starting in 2027. Counts toward lifetime rankings, never any Season score.';
  const seasonFinalNote='Awarded after the seven-day verification window. Tied players share competition ranks. '+seasonNote;
  for(const [id,emoji,name,description,threshold,note] of [
    ['legacy_trophy_hunter_of_the_year','👑','Trophy Hunter of the Year','Finish first in a finalized calendar-year Trophy Hunters Season.',0,seasonFinalNote],
    ['legacy_season_runner_up','🥈','So Close!','Finish second in a finalized Trophy Hunters Season.',0,seasonFinalNote],
    ['legacy_season_bronze','🥉','On the Podium','Finish third in a finalized Trophy Hunters Season.',0,seasonFinalNote],
    ['season_hunt_begins','🌱','The Hunt Begins','Earn your first qualifying trophy of the Season.',1,seasonNote],
    ['season_points_25','⚔️','Seasoned Hunter','Earn 25 Season points in one calendar year.',25,seasonNote],
    ['season_points_50','🔥','The Pursuit','Earn 50 Season points in one calendar year.',50,seasonNote],
    ['season_points_100','💯','Century Club','Earn 100 Season points in one calendar year.',100,seasonNote],
    ['season_points_250','👑','Season of Glory','Earn 250 Season points in one calendar year.',250,seasonNote],
    ['season_all_year_long','📅','All Year Long','Earn at least one qualifying trophy in each of the 12 calendar months of a Season.',12,seasonNote],
    ['season_defending_champion','🛡️','Defending Champion','Win two consecutive finalized Trophy Hunters Seasons.',0,'Lifetime milestone. Shared championships count. Never contributes to Season points.'],
    ['season_dynasty','🏛️','The Dynasty','Win three finalized Trophy Hunters Seasons in total.',0,'Lifetime milestone. Wins need not be consecutive. Shared championships count. Never contributes to Season points.'],
    ['divine_season_master_of_ages','💎','Master of the Ages','Win five finalized Trophy Hunters Seasons in total.',0,'Lifetime Divine milestone. Shared championships count. Never contributes to Season points.']
  ]) add(id,id==='divine_season_master_of_ages'?'divine':'season',emoji,name,description,id,threshold,'live',note);
  const unknownRarities=entries.filter(entry=>!Object.prototype.hasOwnProperty.call(APPROVED_RARITY,entry.id));
  const unusedRarities=Object.keys(APPROVED_RARITY).filter(id=>!entries.some(entry=>entry.id===id));
  const duplicateIds=entries.filter((entry,i)=>entries.findIndex(other=>other.id===entry.id)!==i);
  if(unknownRarities.length||unusedRarities.length||duplicateIds.length)
    throw new Error('Achievement rarity catalog mismatch: missing='+unknownRarities.map(entry=>entry.id).join(',')+' unused='+unusedRarities.join(',')+' duplicate='+duplicateIds.map(entry=>entry.id).join(',')+' count='+entries.length);

  // Public, read-only achievement descriptions for the verified Inbox trophy detail view.
  // Never export SECRET_GOALS or operator-only reveal data.
  window.arcadePublicAchievementCatalog=Object.freeze(Object.fromEntries(entries.map(entry=>{
    const secret=entry.kind.startsWith('secret_')||entry.kind==='easter_egg'||entry.kind==='never_give_up';
    return [entry.id,Object.freeze({name:entry.name,description:entry.description,emoji:entry.emoji,
      rarity:APPROVED_RARITY[entry.id]||null,category:entry.category,secret,legacy:APPROVED_RARITY[entry.id]==='legacy',
      points:window.arcadeTrophyPoints?.valueForRarity(entry.id,APPROVED_RARITY[entry.id]),
      // Public clarification only; never expose secret unlock conditions here.
      note:secret?'':entry.note})];
  })));
  if(typeof window.dispatchEvent==='function'&&typeof Event==='function')window.dispatchEvent(new Event('arcade-trophy-catalog-ready'));
  // These are discovery hints only; no client-side action can award a trophy.
  const SECRET_GOALS={
    secret_everyday_hero:'Receive Hero of the Week from Big Daddy for the first time.',
    secret_fatality_dealt:'Win a verified played Duel with a positive score at least five times your rival’s positive score.',
    secret_fatality_received:'Lose a verified played Duel in which your rival scores at least five times your positive score.',
    secret_frogger_management:'Challenge FO to a Duel on Frogger. FO earns this by submitting a verified qualifying score in a Frogger Duel.',
    secret_pong_perfection:'Win a verified game of Pong 15–0.',
    secret_high_five:'Submit approved scores on five different games in one Eastern day.',
    secret_night_owl:'Submit an approved score between midnight and 3:00 AM Eastern.',
    secret_back_from_the_dead:'Regain a #1 record you previously held and lost.',
    secret_double_trouble:'Take #1 on two different games in one Eastern day.',
    secret_photo_finish:'Submit an approved score strictly below, but within 1% of, an already observed #1 record. The Gold record must have been observed before submission.',
    secret_king_for_a_day:'Be observed holding a #1 record at least 24 hours apart, without a recorded loss of Gold.',
    secret_treasure_hunter:'Establish the first verified #1 on a game previously observed with no approved scores.',
    secret_arcade_hopper:'Submit approved scores on ten different games within seven consecutive days.',
    secret_just_in_time:'Beat the locked starting Daily Champion in the last five minutes before Eastern midnight.',
    secret_props_machine:'Give Props to three different players on one Eastern calendar day.'
  };
  const revealedSecrets=new Set(); // Operator-only reveals; never persisted.
  let verifiedOperator=false;
  window.addEventListener('arcade-verified-admin-changed',event=>{
    verifiedOperator=event.detail?.verified===true;
    if(!verifiedOperator)revealedSecrets.clear();
    if(!dialog.hidden)draw();
  });
  let awards=[],plays=[],history={},goldState={},players=[],selected='',category='all',previousFocus=null,loading=false;
  let ledgerReady=false,progressSnapshot=null,socialProgress=null,competitiveProgress=null;
  let roomMode=false;
  const roomButton=document.createElement('button');
  roomButton.type='button';roomButton.className='achievement-room-toggle';
  roomButton.setAttribute('aria-pressed','false');roomButton.hidden=true;
  select.insertAdjacentElement('afterend',roomButton);
  function updateRoomButton(){
    roomButton.hidden=!selected;
    roomButton.textContent=roomMode?'🏆 SHOW ALL ACHIEVEMENTS':'🏆 MY TROPHY ROOM';
    roomButton.setAttribute('aria-pressed',String(roomMode));
  }
  roomButton.addEventListener('click',()=>{if(!selected)return;deepEntryId=null;roomMode=!roomMode;category='all';drawFilters();draw();});
  const el=(tag,cls,text)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    return node;
  };
  const uniqueAwards=(player)=>window.arcadeCountableAwards(awards.filter(a=>a && a.player && String(a.player).trim().toUpperCase()===player));
  const awardsOf=(player,type)=>uniqueAwards(player).filter(a=>a.type===type);
  function count(player,kind){
    const fromHistory=history?.players?.[player]?.participation?.[kind];
    if(Number.isInteger(fromHistory)&&fromHistory>=0)return fromHistory;
    const values=new Set();
    for(const p of plays)if(p?.kind===kind&&String(p.player||'').toUpperCase()===player){
      const day=kind==='monthly'?String(p.event_month||p.date||'').slice(0,7):String(p.date||'');
      if(day)values.add(day);
    }
    for(const a of uniqueAwards(player)){
      const map={daily_champion:'daily',thursday_champion:'thursday',gotm_champion:'monthly'};
      if(map[a.type]!==kind)continue;
      const day=kind==='monthly'?String(a.event_month||a.date||'').slice(0,7):String(a.date||'');
      if(day)values.add(day);
    }
    return values.size;
  }
  function streak(player,kind){
    const n=history?.players?.[player]?.longest_verified_streaks?.[kind];
    return Number.isInteger(n)&&n>=0?n:0;
  }
  function goldImprovements(player){
    const rows=Array.isArray(goldState.improvements)?goldState.improvements:[];
    return new Set(rows.filter(e=>e&&String(e.player||'').toUpperCase()===player)
      .map(e=>String(e.score_id||'')).filter(Boolean)).size;
  }
  function unlocked(player,entry){
    const playerAwards=uniqueAwards(player);
    if(entry.category==='season')return playerAwards.some(a=>a.type===entry.kind);
    if(entry.kind.startsWith('legacy_')||entry.kind.startsWith('divine_')||entry.kind.startsWith('olympic_'))return playerAwards.some(a=>a.type===entry.kind);
    if(entry.kind.startsWith('fight_club_')||entry.kind.startsWith('trivia_'))return playerAwards.some(a=>a.type===entry.kind);
    if(entry.kind.startsWith('duel_'))return playerAwards.some(a=>a.type===entry.kind);
    if(entry.kind==='daily_champion'||entry.kind==='thursday_champion'||entry.kind==='gotm_champion')
      return playerAwards.some(a=>a.type===entry.kind);
    if(entry.kind==='holiday_milestone'||entry.kind==='arcade_olympics_milestone')
      return playerAwards.some(a=>a.id===entry.kind+':'+player+':'+entry.threshold);
    if(entry.kind==='holiday_grand_slam'||entry.kind==='arcade_olympics_participation')
      return playerAwards.some(a=>a.type===entry.kind);
    if(entry.kind.startsWith('holiday_'))
      return playerAwards.some(a=>a.type===entry.kind || a.id===entry.kind+':'+player);
    if(entry.kind==='monthly_benchmark')
      return playerAwards.some(a=>a.type==='gotm_beat_average');
    if(entry.kind==='monthly_average')
      return playerAwards.some(a=>a.type==='gotm_beat_player_average');
    if(entry.kind==='monthly_podium')
      return playerAwards.some(a=>a.type==='gotm_podium_'+entry.threshold);
    if(entry.kind==='personal_best_milestone')
      return playerAwards.some(a=>a.id==='personal_best_milestone:'+player+':'+entry.threshold);
    if(entry.kind==='never_give_up')
      return playerAwards.some(a=>a.type==='never_give_up'||a.id==='never_give_up:'+player);
    if(entry.kind==='social_trash_talk'||entry.kind==='social_give_props'||entry.kind==='moments_submission')
      return playerAwards.some(a=>a.id===entry.kind+':'+player+':'+entry.threshold);
    if(entry.kind==='daily_champion_mastery')
      return playerAwards.some(a=>a.id==='daily_champion_mastery:'+player+':'+entry.threshold);
    if(entry.kind==='golden_encore')
      return playerAwards.some(a=>a.id==='golden_encore:'+player+':'+entry.threshold);
    if(entry.kind.endsWith('_participation')||entry.kind.endsWith('_streak'))
      return playerAwards.some(a=>a.id===entry.kind.replace('_participation','_participation').replace('_streak','_streak')+':'+player+':'+entry.threshold);
    if(entry.kind.startsWith('secret_') || entry.kind==='easter_egg')
      return playerAwards.some(a=>a.type===entry.kind || a.id===entry.kind+':'+player);
    return false;
  }
  // A tracker is display-only. The permanent award ledger alone decides ownership.
  // Keep one explicit mapping so a numeric rank, secret goal or one-off trophy
  // can never accidentally become a cumulative progress bar.
  function progressSpec(entry){
    const k=entry.kind, snapshot=(key,target=entry.threshold)=>({source:'snapshot',key,target});
    const ledger=(key,target=entry.threshold)=>({source:'ledger',key,target});
    const dynamic=(source,key,target)=>({source,key,target});
    if(entry.status!=='live'||k.startsWith('secret_')||k==='easter_egg'||k==='never_give_up')return null;
    if(/^(daily|thursday|monthly)_(participation|streak)$/.test(k))return dynamic('challenge',k,entry.threshold);
    if(k==='daily_champion_mastery'||k==='golden_encore')return dynamic('challenge',k,entry.threshold);
    if(k==='social_trash_talk'||k==='social_give_props'||k==='moments_submission')return dynamic('social',k,entry.threshold);
    if(k==='personal_best_milestone'||k==='holiday_milestone')return snapshot(k);
    if(k==='arcade_olympics_milestone')return ledger('olympic_years');
    let m=k.match(/^holiday_birthday_(milestone|streak)_(\d+)$/);
    if(m)return snapshot('birthday_'+m[1],Number(m[2]));
    m=k.match(/^fight_club_(participation|streak|victory)(?:_(\d+))?$/);
    if(m)return dynamic('fight','fight_club_'+m[1],Number(m[2]||1));
    if(k==='fight_club_second_wind')return dynamic('fight','fight_club_bonus',1);
    if(k==='trivia_attendance_7')return dynamic('competitive','trivia_attendance_weeks',1);
    if(k==='trivia_year_360')return {...dynamic('competitive','trivia_year_days',360),repeat:true,year:Number(window.arcadeTrophyPoints?.easternDay().slice(0,4)||new Date().getFullYear())};
    if(k==='trivia_year_platinum')return dynamic('competitive','trivia_years',5);
    if(k==='trivia_birthday')return dynamic('competitive','trivia_birthday',1);
    m=k.match(/^trivia_(attendance_weeks|perfect_weeks|participation|correct|streak|attendance)_(\d+)$/);
    if(m)return dynamic('competitive','trivia_'+m[1],Number(m[2]));
    const duel={duel_roll:['duel_streak',3],duel_undefeated:['duel_streak',5],duel_first_blood:['duel_wins',1],
      duel_five_wins:['duel_wins',5],duel_25_wins:['duel_wins',25],duel_50_wins:['duel_wins',50],divine_god_of_war:['duel_wins',100],
      duel_seasoned:['duel_plays',10],duel_25_plays:['duel_plays',25],duel_50_plays:['duel_plays',50]};
    if(duel[k])return dynamic('competitive',...duel[k]);
    const olympic={olympic_trifecta:['olympic_trifecta',3],olympic_defender:['olympic_gold_streak',2],olympic_dynasty:['olympic_gold_streak',3],
      olympic_untouchable:['olympic_untouchable',10],olympic_marksman:['olympic_marksman',5],olympic_ironman:['olympic_participation_streak',10],
      olympic_eternal:['olympic_participation_streak',15],olympic_bottom_dweller:['olympic_bottom_dweller',2],olympic_clean_sweep:['olympic_clean_sweep',5],olympic_perfectionist:['olympic_perfectionist',5]};
    if(olympic[k])return snapshot(...olympic[k]);
    if(k==='holiday_grand_slam')return {...snapshot(k,progressSnapshot?.targets?.[k]),year:progressSnapshot?.holiday_year||Math.max(2027,new Date().getFullYear()),repeat:true};
    if(k==='season_defending_champion')return ledger('season_win_streak',2);
    if(k==='season_dynasty'||k==='divine_season_master_of_ages')return ledger('season_wins',k==='season_dynasty'?3:5);
    if(entry.category==='season'&&/^season_(hunt_begins|points_\d+|all_year_long)$/.test(k))return {...dynamic('season',k,entry.threshold),repeat:true,year:window.arcadeTrophyPoints?.seasonYear()};
    if(k==='divine_daily_500'||k==='divine_daily_1000')return dynamic('challenge','daily_participation',entry.threshold);
    if(k==='divine_godslayer')return dynamic('challenge','daily_champion_mastery',entry.threshold);
    if(k==='divine_unbroken')return dynamic('challenge','daily_streak',entry.threshold);
    if(k==='divine_eternal_legion')return dynamic('challenge','thursday_participation',entry.threshold);
    if(k==='divine_golden_god'||k==='divine_father_time')return snapshot(k);
    if(k==='divine_ascended')return ledger('olympic_gold_years');
    if(k==='divine_celestial_calendar')return ledger('holiday_slam_years');
    if(k==='divine_grandmaster')return snapshot(k,progressSnapshot?.targets?.[k]);
    if(k==='divine_final_form'||k==='divine_platinum')return dynamic('collection',k,null);
    return null;
  }
  const validCount=n=>Number.isSafeInteger(n)&&n>=0;
  function progress(player,entry){
    const spec=progressSpec(entry);if(!spec)return null;
    let {key,target,source,repeat,year}=spec,n=null;
    const rows=uniqueAwards(player);
    const won=unlocked(player,entry);
    const yearSet=(type,filter=()=>true)=>new Set(rows.filter(a=>a.type===type&&filter(a))
      .map(a=>String(a.event_year||a.holiday_year||a.year||'')).filter(y=>/^20\d{2}$/.test(y)).map(Number));
    const maxRun=years=>{let best=0,run=0,previous=null;for(const y of [...years].sort((a,b)=>a-b)){run=y===previous+1?run+1:1;best=Math.max(best,run);previous=y;}return best;};
    const readMetric=(data,key)=>data&&typeof data==='object'?(validCount(data[player]?.[key])?data[player][key]:0):null;
    if(source==='challenge'){
      if(key==='daily_champion_mastery')n=history?.players?.[player]?.championships?.daily??(ledgerReady?new Set(awardsOf(player,'daily_champion').map(a=>String(a.date||'')).filter(Boolean)).size:null);
      else if(key==='golden_encore')n=goldState?.schema_version===1?goldImprovements(player):null;
      else if(key.endsWith('_participation'))n=history?.schema_version===1||ledgerReady?count(player,key.split('_')[0]):null;
      else if(key.endsWith('_streak'))n=history?.schema_version===1?streak(player,key.split('_')[0]):null;
    }
    if(source==='social')n=readMetric(socialProgress,key);
    if(source==='competitive')n=readMetric(competitiveProgress,key);
    if(source==='fight')n=readMetric(window.arcadeFightClubProgress,key);
    if(source==='snapshot'){
      if(key!=='divine_grandmaster'||validCount(target)&&target>0)n=readMetric(progressSnapshot?.players,key);
      if(key==='divine_grandmaster'&&won&&!target)target=rows.find(a=>a.type===key)?.milestone;
    }
    if(source==='ledger'&&ledgerReady){
      if(key==='olympic_years')n=yearSet('arcade_olympics_participation').size;
      if(key==='olympic_gold_years')n=yearSet('olympic_champion',a=>a.verification_method==='operator_confirmed_olympic_archive').size;
      if(key==='holiday_slam_years')n=yearSet('holiday_grand_slam').size;
      if(key==='season_wins'||key==='season_win_streak'){
        const years=yearSet('legacy_trophy_hunter_of_the_year');
        n=key==='season_wins'?years.size:maxRun(years);
      }
    }
    if(source==='season'&&ledgerReady&&window.arcadeTrophyPoints){
      const api=window.arcadeTrophyPoints,p=api.seasonProgress(rows,window.arcadePublicAchievementCatalog,window.arcadeCountableAwards,year).find(x=>x.player===player);
      n=key==='season_all_year_long'?(p?.months.length||0):key==='season_hunt_begins'?(p?.count||0):(p?.points||0);
    }
    if(source==='collection'){
      const required=entries.filter(e=>e.status==='live'&&e.category!=='legacy'&&e.category!=='divine'&&e.category!=='season'&&(key==='divine_platinum'||APPROVED_RARITY[e.id]==='legendary'));
      target=required.length;if(ledgerReady)n=required.filter(e=>unlocked(player,e)).length;
    }
    // If a source is temporarily missing, show an earned milestone as complete;
    // unknown progress is never fabricated. Repeatable trophies track this year's
    // progress, even when the player already owns a prior year's trophy.
    if(!repeat&&won&&validCount(target))n=target;
    if(!validCount(target)||target===0)target=null;
    if(!validCount(n))n=null;
    return {n,target,year};
  }
  let celebrationTimer=null;
  function celebrateTrophy(entry){
    if(!selected||!unlocked(selected,entry)||dialog.hidden)return;
    const old=dialog.querySelector('.achievement-victory');
    if(old)old.remove();
    if(celebrationTimer!==null){clearTimeout(celebrationTimer);celebrationTimer=null;}
    const overlay=el('div','achievement-victory'+(APPROVED_RARITY[entry.id]==='divine'?' achievement-victory-divine':''));
    overlay.setAttribute('role','status');
    overlay.setAttribute('aria-live','polite');
    const inner=el('div','achievement-victory-inner');
    inner.append(el('span','achievement-victory-glyph',entry.emoji));
    inner.append(el('strong','achievement-victory-heading',APPROVED_RARITY[entry.id]==='divine'?'💠 DIVINE ARTIFACT UNLOCKED!':'🏆 TROPHY CELEBRATION!'));
    inner.append(el('span','achievement-victory-name',entry.name));
    inner.append(el('span','achievement-victory-player',selected+' • VERIFIED ACHIEVEMENT'));
    const dismiss=el('button','achievement-victory-dismiss','CONTINUE ▶');
    dismiss.type='button';
    dismiss.setAttribute('aria-label','Close trophy celebration');
    const stop=()=>{if(celebrationTimer!==null){clearTimeout(celebrationTimer);celebrationTimer=null;}overlay.remove();};
    dismiss.addEventListener('click',stop);
    inner.append(dismiss);
    overlay.append(inner);
    if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      const sparks=el('div','achievement-victory-sparks');
      sparks.setAttribute('aria-hidden','true');
      for(let i=0;i<18;i++){
        const spark=el('span','achievement-victory-spark',i%3===0?'✦':'★');
        spark.style.setProperty('--spark-index',String(i));
        spark.style.setProperty('--spark-angle',(i*20)+'deg');
        sparks.append(spark);
      }
      overlay.append(sparks);
    }
    dialog.append(overlay);
    if(APPROVED_RARITY[entry.id]==='divine')window.arcadeUiSounds?.play('divine-artifact');
    dismiss.focus();
    celebrationTimer=setTimeout(stop,5500);
  }
  let deepAward=null, deepEntryId=null;
  function createTile(entry){
    const won=Boolean(selected)&&unlocked(selected,entry);
    const planned=entry.status==='planned';
    const secret=entry.kind.startsWith('secret_') || entry.kind==='easter_egg' || entry.kind==='never_give_up';
    const concealed=secret&&!won&&!(verifiedOperator&&revealedSecrets.has(entry.id));
    // Fixed difficulty rarity, independent of whether this player has earned it.
    const rarity=APPROVED_RARITY[entry.id];
    const tile=el('article','achievement-tile achievement-rarity-'+rarity+(won?' achievement-tile-earned':'')+(planned?' achievement-tile-planned':''));
    // Compact by default: no descriptions, progress bars or notes are
    // mounted until the player actually taps an achievement.
    tile.dataset.achievementId=entry.id;
    const toggle=el('button','achievement-tile-toggle');
    toggle.type='button';
    toggle.setAttribute('aria-expanded','false');
    toggle.setAttribute('aria-label',concealed?'Show mystery achievement':'Show details for '+entry.name);
    const glyph=el('span','achievement-tile-glyph',concealed&&entry.id!=='easter_egg'?'❓':entry.emoji);
    glyph.setAttribute('aria-hidden','true');
    const title=el('span','achievement-tile-name',concealed?'Secret Achievement':entry.name);
    const status=el('span','achievement-tile-status',won?'★ UNLOCKED':planned?'COMING SOON':entry.category==='legacy'&&entry.kind!=='legacy_trophy_hunter_of_the_year'?'HISTORICAL EXCLUSIVE':'🔒 LOCKED');
    if(won&&(entry.category==='season'||entry.kind==='trivia_year_360')){
      const years=[...new Set(awardsOf(selected,entry.kind).map(a=>a.event_year||String(a.date||'').slice(0,4)))].sort();
      status.append(el('span','achievement-tile-points',years.join(' · ')));
    }
    if(!concealed&&window.arcadeTrophyPoints)status.append(el('span','achievement-tile-points',window.arcadeTrophyPoints.valueForRarity(entry.id,rarity)+' PTS'));
    const chevron=el('span','achievement-tile-chevron','⌄');
    chevron.setAttribute('aria-hidden','true');
    toggle.append(glyph,title,status,chevron);
    const detail=el('div','achievement-tile-details');
    detail.hidden=true;
    const reveal=()=>{
      if(!verifiedOperator||!secret||won||revealedSecrets.has(entry.id))return;
      revealedSecrets.add(entry.id);
      // Rebuild this tile so the newly revealed title and goal appear together.
      tile.replaceWith(createTile(entry));
      const refreshed=[...gallery.querySelectorAll('.achievement-tile')].find(t=>t.querySelector('.achievement-tile-name')?.textContent===entry.name);
      if(refreshed){const b=refreshed.querySelector('.achievement-tile-toggle');b?.focus();b?.click();}
    };
    if(secret&&!won&&verifiedOperator){
      let holdTimer=null;
      const cancel=()=>{if(holdTimer!==null){clearTimeout(holdTimer);holdTimer=null;}};
      const start=()=>{cancel();if(!revealedSecrets.has(entry.id))holdTimer=setTimeout(()=>{holdTimer=null;reveal();},1000);};
      toggle.addEventListener('pointerdown',e=>{if(e.button!==0)return;start();});
      for(const event of ['pointerup','pointercancel','pointerleave','blur','contextmenu'])toggle.addEventListener(event,cancel);
      toggle.addEventListener('contextmenu',e=>{e.preventDefault();});
      toggle.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){if(e.repeat)return;start();}});
      toggle.addEventListener('keyup',e=>{if(e.key===' '||e.key==='Enter')cancel();});
      toggle.style.userSelect='none';toggle.style.webkitUserSelect='none';
      toggle.style.webkitTouchCallout='none';
    }
    toggle.addEventListener('click',()=>{
      const expanding=detail.hidden;
      if(!expanding&&deepEntryId===entry.id)deepEntryId=null;
      if(expanding&&!detail.dataset.built){
        detail.append(el('p','achievement-tile-desc',concealed?'A mystery trophy. Its name and unlock condition are hidden until earned.':entry.description));
        if(secret&&!concealed&&entry.kind!=='easter_egg'&&SECRET_GOALS[entry.id])
          detail.append(el('p','achievement-tile-desc',SECRET_GOALS[entry.id]));
        const tracker=!concealed&&progressSpec(entry);
        if(tracker){
          const result=selected?progress(selected,entry):null;
          const safe=result&&result.n!==null&&result.target!==null;
          const label=result?.year?result.year+(entry.category==='season'?' SEASON PROGRESS: ':' PROGRESS: '):'PROGRESS: ';
          detail.append(el('p','achievement-tile-progress',!selected?'SELECT A PLAYER TO SEE PROGRESS':safe?label+Math.min(result.n,result.target)+' / '+result.target:'VERIFIED PROGRESS TEMPORARILY UNAVAILABLE'));
          if(safe){
            const bar=el('div','achievement-tile-track');
            bar.setAttribute('role','progressbar');
            bar.setAttribute('aria-label',entry.name+' progress');
            bar.setAttribute('aria-valuemin','0');
            bar.setAttribute('aria-valuemax',String(result.target));
            bar.setAttribute('aria-valuenow',String(Math.min(result.n,result.target)));
            const fill=el('div','achievement-tile-fill');
            fill.style.width=(Math.min(100,100*result.n/result.target))+'%';
            bar.append(fill);detail.append(bar);
          }
        }
        if(won){
          const matches=uniqueAwards(selected).filter(a=>{
            // Duel awards use kind:PLAYER IDs; match the verified award type.
            if(entry.category==='season')return a.type===entry.kind;
            if(entry.kind.startsWith('legacy_')||entry.kind.startsWith('divine_')||entry.kind.startsWith('duel_')||entry.kind.startsWith('fight_club_')||entry.kind.startsWith('trivia_')||entry.kind.startsWith('olympic_'))return a.type===entry.kind;
            if(entry.kind==='daily_champion'||entry.kind==='thursday_champion'||entry.kind==='gotm_champion')
              return a.type===entry.kind;
            if(entry.kind==='holiday_milestone'||entry.kind==='arcade_olympics_milestone')
              return a.id===entry.kind+':'+selected+':'+entry.threshold;
            if(entry.kind==='holiday_grand_slam'||entry.kind==='arcade_olympics_participation')
              return a.type===entry.kind;
            if(entry.kind.startsWith('holiday_'))return a.type===entry.kind||a.id===entry.kind+':'+selected;
            if(entry.kind==='monthly_benchmark')return a.type==='gotm_beat_average';
            if(entry.kind==='monthly_average')return a.type==='gotm_beat_player_average';
            if(entry.kind==='monthly_podium')return a.type==='gotm_podium_'+entry.threshold;
            // Award IDs are kind:PLAYER:threshold for milestones, but
            // secret achievements use kind:PLAYER without a threshold.
            if(entry.kind.startsWith('secret_') || entry.kind==='easter_egg')
              return a.type===entry.kind || a.id===entry.kind+':'+selected;
            if(entry.kind==='personal_best_milestone')
              return a.id==='personal_best_milestone:'+selected+':'+entry.threshold;
            if(entry.kind==='never_give_up')
              return a.type==='never_give_up'||a.id==='never_give_up:'+selected;
            if(entry.kind==='social_trash_talk'||entry.kind==='social_give_props'||entry.kind==='moments_submission')
              return a.id===entry.kind+':'+selected+':'+entry.threshold;
            if(entry.kind==='daily_champion_mastery'||entry.kind==='golden_encore'||
               entry.kind.endsWith('_participation')||entry.kind.endsWith('_streak'))
              return a.id===entry.kind+':'+selected+':'+entry.threshold;
            return a.id===entry.id;
          });
          const earned=matches.find(a=>a.id===deepAward?.id)||matches[0];
          if(earned?.date)detail.append(el('p','achievement-tile-earned-date','EARNED '+earned.date));
        }
        if(won){
          const replay=el('button','achievement-celebrate-button','✨ CELEBRATE THIS TROPHY');
          replay.type='button';
          replay.addEventListener('click',()=>celebrateTrophy(entry));
          detail.append(replay);
        }
        if(entry.note&&!concealed&&(!secret||won))detail.append(el('p','achievement-tile-note',entry.note));
        detail.dataset.built='yes';
      }
      detail.hidden=!expanding;
      toggle.setAttribute('aria-expanded',String(expanding));
      toggle.setAttribute('aria-label',concealed?'Mystery achievement':(expanding?'Hide details for ':'Show details for ')+entry.name);
      tile.classList.toggle('achievement-tile-expanded',expanding);
    });
    tile.append(toggle,detail);
    return tile;
  }
  function drawFilters(){
    filters.replaceChildren();
    for(const c of [{id:'all',name:'ALL'},...CATEGORIES]){
      const button=el('button','achievement-filter'+(category===c.id?' is-active':''),c.name);
      button.type='button';button.setAttribute('aria-pressed',category===c.id?'true':'false');
      button.addEventListener('click',()=>{deepEntryId=null;category=c.id;drawFilters();draw();});
      filters.append(button);
    }
  }
  function draw(){
    gallery.replaceChildren();
    const available=entries.filter(e=>e.status==='live'&&e.category!=='legacy'&&e.category!=='divine'&&e.category!=='season');
    const seasonCount=selected?entries.filter(e=>e.category==='season'&&unlocked(selected,e)).length:0;
    const divineCount=selected?entries.filter(e=>e.category==='divine'&&unlocked(selected,e)).length:0;
    const legacyCount=selected?entries.filter(e=>e.category==='legacy'&&unlocked(selected,e)).length:0;
    const total=selected?available.filter(e=>unlocked(selected,e)).length:0;
    const lifetime=selected?uniqueAwards(selected).length:0;
    updateRoomButton();
    summary.textContent=selected&&roomMode?
      '🏆 '+selected+'’S TROPHY ROOM • '+lifetime+' VERIFIED AWARDS • '+total+' / '+available.length+' ACTIVE TROPHY TYPES UNLOCKED':selected?
      selected+' • '+total+' / '+available.length+' ACTIVE ACHIEVEMENTS UNLOCKED • '+entries.filter(e=>e.status==='planned').length+' COMING SOON':
      'SELECT A PLAYER TO EXPLORE PERSONAL TROPHY PROGRESS • '+available.length+' ACTIVE ACHIEVEMENTS • '+entries.filter(e=>e.status==='planned').length+' COMING SOON';
    if(selected)summary.textContent+=' • '+divineCount+' DIVINE';
    if(selected&&legacyCount)summary.textContent+=' • '+legacyCount+' LEGACY';
    if(selected&&seasonCount)summary.textContent+=' • '+seasonCount+' SEASONAL';
    for(const group of CATEGORIES){
      if(category!=='all'&&category!==group.id)continue;
      const list=entries.filter(e=>e.category===group.id && (e.status!=='retired'||(selected&&unlocked(selected,e))) && (!roomMode || (selected && unlocked(selected,e))));
      // Feature the ultimate trophy first in the actual DOM/tab order, without
      // modifying the catalog, other trophy ordering, filters or earned-only rooms.
      const platinumIndex=list.findIndex(e=>e.id==='divine_platinum');
      if(platinumIndex>0)list.unshift(...list.splice(platinumIndex,1));
      if(roomMode&&!list.length)continue;
      const section=el('section','achievement-gallery-group');
      section.append(el('h3','achievement-gallery-heading',group.name));
      const grid=el('div','achievement-gallery-grid');
      for(const entry of list)grid.append(createTile(entry));
      section.append(grid);gallery.append(section);
    }
    if(deepEntryId&&deepAward&&selected===String(deepAward.player).trim().toUpperCase()){
      const target=[...gallery.querySelectorAll('.achievement-tile')].find(t=>t.dataset.achievementId===deepEntryId);
      const toggle=target?.querySelector('.achievement-tile-toggle');
      if(toggle?.getAttribute('aria-expanded')==='false')toggle.click();
    }
    if(roomMode&&selected&&total===0&&legacyCount===0&&divineCount===0&&seasonCount===0){
      gallery.append(el('p','achievement-room-empty','No verified trophies yet. Play challenges and submit approved scores to start your collection!'));
    }
  }
  let verifiedWelcomePlayer='';
  async function loadData(){
    if(loading)return;
    loading=true;
    try{
      const [rawAwards,rawHistory,rawLegends,rawGold,rawEggs,rawSocial,rawProgress]=await Promise.all([
        fetch('./verified-challenge-awards.json?showcase='+Date.now(),{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null),
        fetch('./unified-achievement-history.json?showcase='+Date.now(),{cache:'no-store'}).then(r=>r.ok?r.json():{}).catch(()=>({})),
        fetch('./legends.json?showcase='+Date.now(),{cache:'no-store'}).then(r=>r.ok?r.json():{}).catch(()=>({})),
        fetch('./golden-encore-state.json?showcase='+Date.now(),{cache:'no-store'}).then(r=>r.ok?r.json():{}).catch(()=>({})),
        fetch('https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/arcade-easter-egg',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null),
        fetch('https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/arcade-social-awards?progress=1',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null),
        fetch('./trophy-progress.json?showcase='+Date.now(),{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null),
      ]);
      if(rawAwards?.schema_version===1&&Array.isArray(rawAwards.awards)){
        ledgerReady=true;
        const seen=new Set();
        awards=rawAwards.awards.filter(a=>{
          if(!a||typeof a.id!=='string'||!a.id||seen.has(a.id))return false;
          seen.add(a.id);return true;
        });
        plays=Array.isArray(rawAwards.verified_plays)?rawAwards.verified_plays:[];
      }
      // Mirror claims directly while the periodic GitHub ledger sync catches up.
      // Dedupe against existing permanent ledger IDs.
      if(rawEggs?.schema_version===1 && Array.isArray(rawEggs.claims)){
        const seenIds=new Set(awards.map(a=>a.id));
        for(const claim of rawEggs.claims){
          const player=String(claim?.player_initials||'').trim().toUpperCase();
          if(!/^[A-Z0-9 ]{1,3}$/.test(player)||!player)continue;
          const id='easter_egg:'+player;
          if(seenIds.has(id))continue;
          seenIds.add(id);
          awards.push({id,type:'easter_egg',name:'Easter Egg',player,date:String(claim.claimed_at||'').slice(0,10),verification_method:'player_claimed_discovery'});
        }
      }
      progressSnapshot=rawProgress?.schema_version===1&&rawProgress.players&&rawProgress.targets?rawProgress:progressSnapshot;
      if(rawSocial?.schema_version===1&&rawSocial.progress&&typeof rawSocial.progress==='object')socialProgress=rawSocial.progress;
      if(rawSocial?.schema_version===1&&Array.isArray(rawSocial.competitive_progress)){
        competitiveProgress=Object.fromEntries(rawSocial.competitive_progress.filter(r=>typeof r?.player==='string').map(r=>[r.player,r]));
      }
      // Server-side social activity audit; never award from browser button clicks.
      if(rawSocial?.schema_version===1 && Array.isArray(rawSocial.awards)){
        const seenIds=new Set(awards.map(a=>a.id));
        for(const entry of rawSocial.awards){
          if(!entry || typeof entry.id!=='string'||seenIds.has(entry.id) ||
              !/^(social_(trash_talk|give_props):[A-Z0-9 ]{1,3}:(1|5|10|25|50|100)|secret_props_machine:[A-Z0-9 ]{1,3}|moments_submission:[A-Z0-9 ]{1,3}:(1|5|15|30|60))$/.test(entry.id))continue;
          seenIds.add(entry.id);awards.push(entry);
        }
      }
      const duelAwards=[...await window.arcadeFetchDuelAwards(),...await (window.arcadeFetchFightClubAwards?.()||[]),...await (window.arcadeFetchTriviaAwards?.()||[]),...await (window.arcadeFetchGuyNightAwards?.()||[])];
      const duelSeen=new Set(awards.map(a=>a.id));
      for(const entry of duelAwards)if(!duelSeen.has(entry.id)){duelSeen.add(entry.id);awards.push(entry);}
      history=rawHistory?.schema_version===1?rawHistory:{};
      goldState=rawGold?.schema_version===1?rawGold:{};
      const roster=new Set();
      for(const person of (Array.isArray(rawLegends?.standings)?rawLegends.standings:[]))
        if(person?.player)roster.add(String(person.player).trim().toUpperCase());
      for(const a of awards)if(a?.player)roster.add(String(a.player).trim().toUpperCase());
      for(const p of plays)if(p?.player)roster.add(String(p.player).trim().toUpperCase());
      if(verifiedWelcomePlayer)roster.add(verifiedWelcomePlayer);
      players=[...roster].filter(Boolean).sort();
      const previous=selected;
      select.replaceChildren(el('option','', 'SELECT A PLAYER'));
      select.firstChild.value='';
      for(const name of players){const option=el('option','',name);option.value=name;select.append(option);}
      selected=players.includes(previous)?previous:'';
      if(!selected)roomMode=false;
      select.value=selected;
    }finally{loading=false;draw();applyAwardLink();}
  }
  function show(){
    previousFocus=document.activeElement;
    dialog.hidden=false;
    document.body.classList.add('achievement-showcase-open');
    drawFilters();draw();close.focus();loadData();
  }
  let pendingAwardLink=null;
  function applyAwardLink(){
    if(!pendingAwardLink||dialog.hidden)return;
    const id=pendingAwardLink;
    const a=awards.find(x=>x.id===id);
    if(!a){summary.textContent='Achievement not available yet. Your Trophy Room will refresh when verified records are available.';return;}
    const player=String(a.player||'').trim().toUpperCase();
    if(!players.includes(player))return;
    const prefix=id.split(':')[0],tail=id.split(':').at(-1);
    const aliases={gotm_beat_average:'monthly_benchmark',gotm_beat_player_average:'monthly_average',gotm_podium_1:'monthly_podium_1',gotm_podium_2:'monthly_podium_2',gotm_podium_3:'monthly_podium_3',gotm_champion:'monthly_podium_1'};
    const entry=entries.find(e=>e.id===(aliases[a.type]||prefix+':'+tail))||entries.find(e=>e.id===(aliases[a.type]||prefix));
    if(!entry||!unlocked(player,entry)){summary.textContent='This achievement is not currently available in the Trophy Room.';pendingAwardLink=null;return;}
    pendingAwardLink=null;deepAward=a;deepEntryId=entry.id;selected=player;roomMode=true;category=entry.category;select.value=player;drawFilters();draw();
    const tile=[...gallery.querySelectorAll('.achievement-tile')].find(t=>t.dataset.achievementId===entry.id);
    const button=tile?.querySelector('.achievement-tile-toggle');
    if(button?.getAttribute('aria-expanded')==='false')button.click();
    button?.focus({preventScroll:true});tile?.scrollIntoView({block:'center'});
  }
  function routeAchievement(){
    const hash=location.hash;
    if(hash==='#achievements'){if(dialog.hidden)show();return;}
    if(!hash.startsWith('#achievements?'))return;
    const id=new URLSearchParams(hash.slice('#achievements?'.length)).get('award');
    if(!id||id.length>250||/[\x00-\x1f\x7f]/.test(id))return;
    pendingAwardLink=id;deepAward=null;deepEntryId=null;
    if(dialog.hidden)show();else loadData();
    if(!loading)applyAwardLink();
  }
  function hide(){
    pendingAwardLink=null;deepAward=null;deepEntryId=null;
    if(location.hash==='#achievements'||location.hash.startsWith('#achievements?'))historyReplaceAchievement();
    if(celebrationTimer!==null){clearTimeout(celebrationTimer);celebrationTimer=null;}
    dialog.querySelector('.achievement-victory')?.remove();
    dialog.hidden=true;
    document.body.classList.remove('achievement-showcase-open');
    previousFocus?.focus?.();
  }
  function historyReplaceAchievement(){window.history.replaceState(null,'',location.pathname+location.search);}
  // First redemption welcome: read the existing permanent verified award ledger,
  // never mint trophies or send one push per historical achievement.
  const welcomePending=new Set();
  window.addEventListener('arcade-player-pass-activated', async event=>{
    const player=String(event.detail?.player||'').trim().toUpperCase();
    if(!/^[A-Z0-9 ]{1,24}$/.test(player))return;
    const welcomeKey='arcade-player-pass-trophy-welcome-v1:'+player;
    try{if(localStorage.getItem(welcomeKey)==='shown')return;}catch(_){}
    if(welcomePending.has(player))return;
    verifiedWelcomePlayer=player;
    welcomePending.add(player);
    try{await loadData();}catch(_){welcomePending.delete(player);return;}
    // A verified Player Pass can belong to someone with zero public scores.
    if(!players.includes(player)){
      players.push(player);players.sort();
      const option=el('option','',player);option.value=player;select.append(option);
    }
    const owned=uniqueAwards(player);
    const active=entries.filter(e=>e.status==='live'&&unlocked(player,e));
    const secret=active.filter(e=>e.kind.startsWith('secret_')||e.kind==='easter_egg'||e.kind==='never_give_up').length;
    const legendary=active.filter(e=>APPROVED_RARITY[e.id]==='legendary').length;
    const backdrop=document.createElement('div');
    backdrop.style.cssText='position:fixed;inset:0;z-index:2147483646;background:#05020df0;display:flex;align-items:center;justify-content:center;padding:20px';
    const panel=document.createElement('section');
    panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','Welcome to the Hall of Legends');
    panel.style.cssText='box-sizing:border-box;width:min(440px,100%);padding:24px;border:2px solid #76ff5a;border-radius:18px;background:#170b2d;color:white;text-align:center;box-shadow:0 0 35px #fa42bd77;font:16px system-ui';
    const heading=document.createElement('h2');heading.textContent='🏆 WELCOME TO THE HALL OF LEGENDS!';
    heading.style.cssText='color:#85ff69;font-size:22px';
    const message=document.createElement('p');
    message.textContent=player+', your achievements have been waiting for you!';
    const totals=document.createElement('p');
    totals.textContent=owned.length+' VERIFIED AWARDS • '+legendary+' LEGENDARY • '+secret+' SECRET';
    totals.style.cssText='color:#ff90db;font-weight:800;line-height:1.8';
    const note=document.createElement('p');note.textContent='Your previously earned trophies are safe. New achievements will be celebrated as you earn them.';
    const view=document.createElement('button');view.type='button';view.textContent='🏆 VIEW MY TROPHY ROOM';
    view.style.cssText='padding:13px;margin:8px;border:1px solid #76ff5a;border-radius:9px;background:#25432a;color:white;font-weight:800;cursor:pointer';
    const later=document.createElement('button');later.type='button';later.textContent='CONTINUE TO ARCADE';
    later.style.cssText='padding:13px;margin:8px;border:1px solid #ff83d2;border-radius:9px;background:#311331;color:white;font-weight:800;cursor:pointer';
    const dismiss=()=>{backdrop.remove();welcomePending.delete(player);};
    later.addEventListener('click',dismiss);
    view.addEventListener('click',()=>{
      dismiss();show();selected=player;roomMode=true;category='all';select.value=player;drawFilters();draw();
    });
    backdrop.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();dismiss();}});
    panel.append(heading,message,totals,note,view,later);backdrop.append(panel);document.body.append(backdrop);
    try{localStorage.setItem(welcomeKey,'shown');}catch(_){}
    view.focus();
  });
  window.addEventListener('hashchange',routeAchievement);
  window.addEventListener('pageshow',routeAchievement);
  routeAchievement();
  open.addEventListener('click',show);
  close.addEventListener('click',hide);
  dialog.addEventListener('click',e=>{if(e.target===dialog)hide();});
  select.addEventListener('change',()=>{deepEntryId=null;selected=select.value;roomMode=Boolean(selected);category='all';drawFilters();draw();});
  dialog.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();hide();return;}
    if(e.key!=='Tab')return;
    const items=[...dialog.querySelectorAll('button:not([disabled]),select:not([disabled])')];
    if(!items.length)return;
    const first=items[0],last=items[items.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!dialog.hidden)loadData();});
  window.addEventListener('arcade-easter-egg-earned',()=>{if(!dialog.hidden)loadData();});
  window.addEventListener('arcade-trivia-awards-changed',()=>{if(!dialog.hidden)loadData();});
  window.addEventListener('arcade-guy-night-badges-changed',()=>{if(!dialog.hidden)loadData();});
})();
