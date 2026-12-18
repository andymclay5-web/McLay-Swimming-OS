'use strict';
/* 19 Dec 2026 (Andy: privacy statement, swimmer/parent terms and coach agreement agreed to inside MSOS, not by
   lawyers). The one copy of the wording, shared by the coach app (engines/agreements.js) and the swimmer page
   (swimmer-portal.js). Source: the doc "MSOS privacy statement, swimmer terms and coach agreement" Andy approved.
   Changing a document's wording means raising its version here: everyone is asked to agree again.
   The privacy statement has no version: nobody signs it, it is linked from every agreement screen. */
(function(g){
  const BIZ='McLay Swimming Ltd',CONTACT='andymclay5@gmail.com, PO Box 37, Leithfield Beach';
  const PRIVACY=`<h2>Privacy statement</h2>
<p>McLay Swimming OS (MSOS) is run by ${BIZ}. We collect information about swimmers so their coaches can plan, run and review their training and racing. This statement explains what we collect, why, who sees it and how to see or fix it.</p>
<h3>What we collect</h3>
<ul><li><b>Swimmer details:</b> name, date of birth, sex, squad, para classification, from the club, the swimmer or their parents.</li>
<li><b>Contact details:</b> swimmer and parent emails and phone numbers, from the club's membership list or the family.</li>
<li><b>Training:</b> sessions, attendance, test sets (such as T400), times and stroke rates, from coaches at the pool.</li>
<li><b>Racing:</b> results, splits, personal bests and qualifying times, from coaches and public results sites such as SwimInfo.</li>
<li><b>Coaching notes:</b> typed and spoken notes, race reports and goals, from coaches and the swimmer.</li>
<li><b>Photos and video:</b> clips of swimming taken at training and meets, by coaches.</li>
<li><b>App use:</b> sign-in email, which device was linked and when it was last used.</li></ul>
<h3>Why we collect it</h3>
<ul><li>To write and adjust each swimmer's training and set targets that fit them.</li>
<li>To give feedback on technique and racing, and track progress over time.</li>
<li>To send swimmers and families their programmes, reports and meet information.</li>
<li>To contact a parent in an emergency at the pool.</li></ul>
<p>We do not sell information, use it for advertising or share it with other clubs.</p>
<h3>Who can see it</h3>
<ul><li><b>Andy McLay (head coach):</b> everything.</li>
<li><b>Assistant coaches:</b> the swimmers and squads they coach. Only coaches see parent phone numbers, for emergencies.</li>
<li><b>A swimmer:</b> their own information only, never another swimmer's.</li>
<li><b>A parent:</b> what is shared on their child's parent page.</li>
<li><b>The pool TV:</b> the session on the board, with first names.</li></ul>
<p>Coach notes are shared with the swimmer as short, positive cues unless the coach keeps a note coach-only.</p>
<h3>Services we use</h3>
<p>Some information is stored or processed by these services, some of them outside New Zealand.</p>
<ul><li><b>Supabase</b> stores the cloud copy of MSOS data and videos (Japan, Tokyo).</li>
<li><b>GitHub Pages</b> hosts the app itself, with no swimmer data (United States).</li>
<li><b>OpenAI</b> turns spoken notes into text and tidies wording (United States).</li>
<li><b>Anthropic</b> writes race summaries and answers coaches' questions (United States).</li>
<li><b>Resend or Gmail</b> sends programme and report emails (United States).</li></ul>
<p>We use established providers that have their own security and privacy protections.</p>
<h3>Keeping it safe</h3>
<ul><li>Every account sees only what its role allows, checked by the server, not just hidden in the app.</li>
<li>Swimmer and parent links can be switched off at any time.</li>
<li>The phone keeps a copy so the app works at the pool without internet.</li></ul>
<h3>How long we keep it</h3>
<p>We keep a swimmer's information while they train with us and for 2 years after they leave, so results and history are there if they return. After that we delete it, or sooner if asked, unless the law requires us to keep it.</p>
<h3>Children and young people</h3>
<p>Most of our swimmers are under 18. For swimmers under 13, a parent or guardian agrees to the terms and can see and manage their child's information. Older swimmers can agree for themselves, and their parents can still ask about their information.</p>
<h3>Your rights</h3>
<p>You can ask to see the information we hold about you or your child, and ask us to correct it. We will reply within 20 working days. If you're not happy with how we handle your information, you can complain to the Privacy Commissioner (privacy.org.nz).</p>
<h3>Contact</h3>
<p>Privacy officer: Andy McLay, ${BIZ}, ${CONTACT}.</p>
<p>Last updated: 19 December 2026.</p>`;

  const SWIMMER=`<h2>Swimmer and parent terms</h2>
<p>These terms apply to the MSOS swimmer app and parent page, run by ${BIZ}. By tapping <b>I agree</b>, you accept them. If the swimmer is under 13, a parent or guardian must agree for them.</p>
<h3>1. What the app is for</h3>
<p>The app shows a swimmer their own training, targets, results, goals and coaching feedback. The parent page shows what the coach shares with families. The app supports coaching; it does not replace it.</p>
<h3>2. Your account</h3>
<ul><li>Use your own sign-in or link, and don't share it. If you think someone else has it, tell your coach and we'll switch it off and send a new one.</li>
<li>One account is for one swimmer. Don't try to see another swimmer's information.</li>
<li>We can switch off access if these terms are broken or the swimmer leaves the club.</li></ul>
<h3>3. Health and safety</h3>
<p>Training sessions, targets and feedback are coaching guidance, not medical advice. Tell your coach about any injury, illness or medical condition before training. Stop and get help if something hurts or feels wrong. If you train on your own from an app session, do it somewhere safe and supervised.</p>
<h3>4. Photos, video and notes</h3>
<ul><li>Coaches film swimming to help with technique. Clips of a swimmer are shared only with that swimmer, their family and their coaches.</li>
<li>Don't download, post or share another swimmer's clips or information.</li>
<li>If you'd rather a swimmer wasn't filmed, tell the head coach and we'll respect that.</li></ul>
<h3>5. What you can add</h3>
<p>Swimmers can add goals, feedback and comments. Keep it respectful. We may remove anything that isn't.</p>
<h3>6. Ownership</h3>
<p>MSOS, its design, code and coaching methods belong to ${BIZ}. You may use the app for the swimmer's own training. Don't copy, sell or try to rebuild it. The swimmer's own information stays theirs; see the privacy statement.</p>
<h3>7. Availability</h3>
<p>We try to keep the app working, but it may sometimes be unavailable or wrong. Check anything important, like a meet time, with your coach.</p>
<h3>8. Cost</h3>
<p>The app is free during the trial. If we offer paid features later, we'll tell you first and nobody will be charged without agreeing. Paying or not never changes the coaching a swimmer gets.</p>
<h3>9. Changes and leaving</h3>
<p>If we change these terms, we'll ask you to agree again in the app. You can stop using the app at any time and ask us to delete the swimmer's information, as set out in the privacy statement.</p>
<h3>10. Contact</h3>
<p>${BIZ}, ${CONTACT}. These terms are governed by New Zealand law.</p>`;

  const COACH=`<h2>Coach agreement</h2>
<p>This agreement is between ${BIZ} and each coach given access to MSOS. Tapping <b>I agree</b> accepts it, and it applies for as long as you have access and afterwards where it says so.</p>
<h3>1. Your access</h3>
<p>You get MSOS to coach the squads and swimmers Andy assigns to you. Use it only for that. Your sign-in is yours alone; don't share it or let a swimmer or parent use your phone signed in.</p>
<h3>2. Swimmer information is confidential</h3>
<ul><li>Swimmer details, parent contacts, notes, results and videos are for coaching only. Don't share them outside the coaching team, post them, or keep copies on your own devices or accounts.</li>
<li>Parent phone numbers are for emergencies and club business only.</li>
<li>Most swimmers are children. Treat their information, photos and video with extra care, and follow the club's safeguarding rules.</li>
<li>If something goes wrong (a lost phone, a message to the wrong person, a clip shared by mistake), tell Andy the same day.</li>
<li>This continues after your access ends.</li></ul>
<h3>3. MSOS belongs to ${BIZ}</h3>
<p>MSOS, including its code, design, training models, session library and reports, belongs to ${BIZ}. Don't copy, screenshot for use elsewhere, rebuild, sell or give it to another club or coach. Session ideas and feedback you share inside MSOS can be used by Andy to improve it.</p>
<h3>4. Coaching notes</h3>
<p>Write notes about swimmers that are honest and useful. Notes are shared with swimmers as clean, positive cues unless marked coach-only, so never write anything you wouldn't be comfortable explaining to the swimmer's family.</p>
<h3>5. Ending access</h3>
<p>Andy can change or end your access at any time, for example when you stop coaching the squad. When it ends, stop using MSOS and delete any swimmer information you have outside it.</p>
<h3>6. Contact</h3>
<p>${BIZ}, ${CONTACT}. This agreement is governed by New Zealand law.</p>`;

  g.MSOS_AGREEMENTS=Object.freeze({
    versions:Object.freeze({swimmer_terms:1,coach_agreement:1}),
    parentAge:13,
    html:Object.freeze({privacy:PRIVACY,swimmer_terms:SWIMMER,coach_agreement:COACH})
  });
})(typeof window!=='undefined'?window:globalThis);
