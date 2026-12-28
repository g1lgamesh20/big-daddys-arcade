-- Read-only synthetic evidence: tests the calculator without inserting any actual attempts.
do $verify$
declare a date[];c date[];n bigint;d date;
begin
 a:=array(select date '2026-12-22'+i from generate_series(0,83)i);
 c:=array(select date '2026-12-22'+i from generate_series(0,83)i where i%7<>3);
 select progress,earned_day into n,d from arcade_private.trivia_refined_evidence(a,c,'01-02',date '2027-03-15') where kind='trivia_attendance_weeks_12';
 if n<>12 or d is distinct from date '2027-03-15' then raise exception '12-week participation incorrect'; end if;
 select progress into n from arcade_private.trivia_refined_evidence(a,c,'01-02',date '2027-03-15') where kind='trivia_perfect_weeks_4';
 if n<>0 then raise exception 'Incorrect answers counted as perfect weeks'; end if;
 select earned_day into d from arcade_private.trivia_refined_evidence(a,c,'01-02',date '2027-03-15') where kind='trivia_birthday';
 if d is distinct from date '2027-01-02' then raise exception 'Birthday mismatch'; end if;
 a:=array(select date '2026-12-22'+i from generate_series(0,27)i);
 select earned_day into d from arcade_private.trivia_refined_evidence(a,a,null,date '2027-01-18') where kind='trivia_perfect_weeks_4';
 if d is distinct from date '2027-01-18' then raise exception 'Four perfect weeks failed'; end if;
 a:=array(select date '2026-12-22'+i from generate_series(0,20)i where i<>8);
 select progress into n from arcade_private.trivia_refined_evidence(a,a,null,date '2027-01-11') where kind='trivia_attendance_weeks_2';
 if n<>1 then raise exception 'Missed day did not break weekly streak'; end if;
 a:=array(select date '2027-01-01'+i from generate_series(0,179)i);
 select earned_day into d from arcade_private.trivia_refined_evidence(a,'{}',null,date '2027-06-29') where kind='trivia_attendance_180';
 if d is distinct from date '2027-06-29' then raise exception '180-day consecutive milestone failed'; end if;
 a:=array(select make_date(y,1,1)+i from generate_series(2027,2031)y cross join generate_series(0,359)i);
 select count(*) into n from arcade_private.trivia_refined_evidence(a,'{}',null,date '2031-12-31') where kind='trivia_year_360' and earned_day is not null;
 if n<>5 then raise exception 'Five distinct years not earned'; end if;
 select earned_day into d from arcade_private.trivia_refined_evidence(a,'{}',null,date '2031-12-31') where kind='trivia_year_platinum';
 if d is distinct from date '2031-12-26' then raise exception 'Year Platinum qualification mismatch'; end if;
 a:=array(select date '2027-01-01'+i from generate_series(0,358)i);
 select earned_day into d from arcade_private.trivia_refined_evidence(a,'{}',null,date '2027-12-31') where kind='trivia_year_360';
 if d is not null then raise exception '359-day year awarded early'; end if;
end $verify$;
select 'PASS: refined trivia evidence' as result;
