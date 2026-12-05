'use strict';
// 4 Dec 2026: Andy talked Seth's 800 free through with "Talk this heat" and wanted the app to turn it into the post-race
// report ("time splits and notes of feedback"). This is his real transcript, verbatim, as the transcriber wrote it
// (1:16.12 as "116.12", "the third 50, 42.53" as "350.42.53", 11:22.38 as "11.22.38").
const assert=require('node:assert/strict');
require('../engines/meet-race-report.js');const R=globalThis.MSOS4.raceReport;
const SAID=`🎙 First length, we're looking good in the length. The legs might be going a little bit more than we want. Second length. Our first 50 split is 34.66. Only our second length, a stroke rate of 37. We're looking pretty good. Comes to 100. 41.46 and 116.12 at 100. Stroke rate 37. 350.42.53. Stroke rate 37 consistent there. 450.43.49. 200 time 242.12. Pick it up a little bit there, mate. Stroke rate 37 still. Got a nice rhythm holding that rate. The legs are consistently in the stroke. Still a little bit of movement through the body like we talked about in training the other day. 550 was 43.96. Stroke rate 38. Stroke rate 38. I like the lift I'm seeing through this portion of the race. 44.36 on that 50. So we increased the rate, but we lost our connection a little bit there. Stroke rate 36. The wave on. And turning at 43.80. 400 split 537.22. Stroke rate 38.5. Turns in 43.7. Stroke rate 40. That's a boy. Need to work on those 43s though. Turns at 44.7. All right, we're approaching 600 meters. Turn 44.71. 834.33. Stroke rate 38.5 still. And it looks to have lifted intensity with Dando Jagat. 43.73. Stroke rate 38.9. Stroke rate 39. Turns at 42.61. And it was 41 stroke rate. Stroke rate 42. 42.20 was that split. Last length. Good lift. Stroke rate 40. Just noticing a little bit of crossover in that pull, particularly when he breathes. We just need to keep that line in the body a little bit more. The kick's quite effective, but it's kind of following that movement through the body as well. So I really work on Seth holding his line better with his freestyle. More core control. Last 50. 39.51. His time was 11.22.38.`;
const rep=R.make(SAID,{distance:800});
const splits=rep.rows.map(r=>R.clock(r.split)+(r.calc?'*':''));
assert.deepEqual(splits,['34.66','41.46','42.53','43.49','43.96','44.36','43.80','42.96*','43.70','44.70','44.71','44.00*','43.73','42.61','42.20','39.51'],'all 16 50s, two worked out from the 400 and 600 totals and marked');
assert.equal(R.clock(rep.final),'11:22.38','final time as said');
assert.deepEqual(rep.rows.filter(r=>r.totalSaid).map(r=>[r.at,R.clock(r.total)]),[[100,'1:16.12'],[200,'2:42.12'],[400,'5:37.22'],[600,'8:34.33'],[800,'11:22.38']],'spoken totals kept as said');
assert.deepEqual(rep.halves.map(R.clock),['5:37.22','5:45.16']);
assert.ok(rep.checks.some(c=>/2:42\.14.*2:42\.12/.test(c)),'the 0.02 disagreement at the 200 is flagged, not smoothed');
assert.ok(rep.rows[1].rates.includes(37),'rate said on the second length goes on the second 50');
assert.ok(!rep.rows.flatMap(r=>r.rates).some(v=>v<30),'no split read as a rate');
assert.ok(rep.feedback.some(f=>/crossover in that pull/.test(f)),'stroke feedback kept');
assert.ok(rep.feedback.some(f=>/core control/i.test(f)));
assert.ok(!rep.feedback.some(f=>/^\s*Stroke rate \d/.test(f)),'bare rate call-outs are not feedback');
// nothing invented: a race with no times gives no rows
assert.equal(R.make('Great start, nice breakout, faded on the last wall.',{distance:200}).rows.length,0);
// a missed total that cannot be placed is flagged, not forced in
const odd=R.make('50 split 30.10. 100 at 2:40.00.',{distance:200});assert.equal(odd.rows.length,1);assert.ok(odd.checks.length);

// 5 Dec 2026, E35 H3 (Zakhar + Conor in one recording): each swimmer's part, as split by name. Conor's second 50 was a
// 1:00.40 -- over a minute but a split, not a total.
{const z=R.make('Zakhar turns 43.82. Zakhar coming home strong. 49.61 and 1.33.43 for Zakhar.',{distance:100});
 assert.deepEqual(z.rows.map(r=>R.clock(r.split)),['43.82','49.61']);assert.equal(R.clock(z.final),'1:33.43');assert.deepEqual(z.checks,[]);
 const c=R.make('That was 57.42. Connor\'s good. That movement\'s still more up and down. And 1.00.40, 1.57.82.',{distance:100});
 assert.deepEqual(c.rows.map(r=>R.clock(r.split)),['57.42','1:00.40']);assert.equal(R.clock(c.final),'1:57.82');assert.deepEqual(c.checks,[]);}

// 5 Dec 2026: the transcriber looped on Seth's second recording ("Stroke rate 38.5. Turns 41." ~100 times) -- kept once.
{const c=R.collapseLoops('Turns 44.7. '+'Stroke rate 38.5. Turns 41. '.repeat(50)+'Good finish.');assert.equal(c.text,'Turns 44.7. Stroke rate 38.5. Turns 41. Good finish.');assert.equal(c.removed,98);
 assert.equal(R.collapseLoops('Rate 37. Rate 37. Kick well.').removed,0,'twice is left alone');}
// a written summary is only used when every number in it is one the race has
assert.equal(R.numbersOk({summary:'Seth went 11:22.38, out in 5:37.22',pacing:'dropped to 44.71 at 550',technique:[],focus:[]},{rep}),true);
assert.equal(R.numbersOk({summary:'Seth went 11:20.00',pacing:'',technique:[],focus:[]},{rep}),false);
{const pl=R.plain(rep,{name:'Seth Knights',event:'800 Freestyle'});assert.equal(pl.summary,'Seth Knights · 800 Freestyle — 11:22.38.');assert.match(pl.pacing,/First half 5:37.22, second 5:45.16/);}
console.log('MEET_RACE_REPORT_PASS');
