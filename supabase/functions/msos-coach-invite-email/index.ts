// 29 Dec 2026 (Andy: "Can I have an email sent him via msos giving him access and instructions" -- Shane, the Timaru
// coach, for camp). After the head coach creates a coach invite, this emails it: the join link and how to use MSOS.
//
// Safety: head coach only (mclay_is_owner). The phone sends only the invite's code; the address is the one on that
// invite (public.coach_invitations, made by the head coach), so this can't email anyone else. The invite must be live
// (active, not accepted, not expired). Replies go to the head coach. Sent the same way as the programme emails
// (Gmail app password from secrets or msos_private_settings, else Resend).
import nodemailer from "npm:nodemailer@6.9.16";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
const RESEND = Deno.env.get("RESEND_API_KEY") || "";
let GMAIL_USER = (Deno.env.get("GMAIL_USER") || "").trim();
let GMAIL_PASS = (Deno.env.get("GMAIL_APP_PASSWORD") || "").replace(/\s+/g, "");
const GMAIL_NAME = (Deno.env.get("MSOS_EMAIL_NAME") || "McLay Swimming").trim();
let FROM = "", VIA = "resend";
const svc = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };
async function loadMailSettings() {
  if (!(GMAIL_USER && GMAIL_PASS)) {
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/msos_private_settings?select=name,value&name=in.(GMAIL_USER,GMAIL_APP_PASSWORD)`, { headers: svc });
      if (r.ok) for (const row of await r.json()) { if (row.name === "GMAIL_USER") GMAIL_USER = String(row.value || "").trim(); if (row.name === "GMAIL_APP_PASSWORD") GMAIL_PASS = String(row.value || "").replace(/\s+/g, ""); }
    } catch { /* falls back to Resend */ }
  }
  VIA = GMAIL_USER && GMAIL_PASS ? "gmail" : "resend";
  FROM = VIA === "gmail" ? `${GMAIL_NAME} <${GMAIL_USER}>` : (Deno.env.get("MSOS_EMAIL_FROM") || "");
}
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const EMAIL = /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[^@\s,;<>"]+$/;
const clean = (v: unknown) => String(v ?? "").trim();
const esc = (s: unknown) => clean(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const APP = "https://andymclay5-web.github.io/McLay-Swimming-OS/";
const day = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-NZ", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", "");

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let body: { organisation_id?: string; token?: string; app_url?: string; note?: string; check?: boolean } = {};
  try { body = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const org = clean(body.organisation_id), token = clean(body.token);
  if (!/^[0-9a-f-]{36}$/i.test(org)) return json({ error: "organisation_id required" }, 400);
  const auth = req.headers.get("Authorization") || ""; if (!auth) return json({ error: "Sign in first" }, 401);
  const who = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON, Authorization: auth } });
  if (!who.ok) return json({ error: "Sign in again" }, 401);
  const user = await who.json();
  const owner = await fetch(`${SUPABASE_URL}/rest/v1/rpc/mclay_is_owner`, { method: "POST", headers: { apikey: ANON, Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify({ target_org: org }) });
  if (!owner.ok || (await owner.json()) !== true) return json({ error: "Only the head coach can email an invite" }, 403);
  await loadMailSettings();
  const ready = VIA === "gmail" ? true : !!(RESEND && FROM);
  if (body.check) return json({ ready, from: ready ? FROM : null });
  if (!ready) return json({ error: "Email sending isn't set up yet." }, 503);
  if (!/^[0-9a-f]{16,128}$/i.test(token)) return json({ error: "Invite code missing" }, 400);

  const ir = await fetch(`${SUPABASE_URL}/rest/v1/coach_invitations?organisation_id=eq.${org}&token=eq.${token}&select=email,display_name,assigned_squads,active,accepted_at,expires_at`, { headers: svc });
  const inv = ir.ok ? (await ir.json())[0] : null;
  if (!inv) return json({ error: "That invite wasn't found." }, 404);
  if (!inv.active || inv.accepted_at || (inv.expires_at && Date.parse(inv.expires_at) < Date.now())) return json({ error: "That invite is no longer open — create a new one." }, 409);
  const to = clean(inv.email).toLowerCase(); if (!EMAIL.test(to)) return json({ error: "The invite's email address isn't valid." }, 400);

  // a group among the squads (e.g. Camp): its dates, from the swimmers in it
  const squads: string[] = Array.isArray(inv.assigned_squads) ? inv.assigned_squads : [];
  const ar = await fetch(`${SUPABASE_URL}/rest/v1/athletes?organisation_id=eq.${org}&select=source_profile`, { headers: svc });
  const spans = new Map<string, { from: string; to: string }>();
  if (ar.ok) for (const a of await ar.json()) for (const g of Array.isArray(a?.source_profile?.msos_groups) ? a.source_profile.msos_groups : []) {
    const k = clean(g?.name).toLowerCase(); if (!k || !g.from || !g.to) continue; const s = spans.get(k) || { from: g.from, to: g.to };
    if (g.from < s.from) s.from = g.from; if (g.to > s.to) s.to = g.to; spans.set(k, s);
  }
  const groups = squads.map((s) => ({ name: s, ...(spans.get(s.toLowerCase()) || {}) })).filter((g: any) => g.from);
  const base = /^https:\/\/andymclay5-web\.github\.io\/McLay-Swimming-OS\//.test(clean(body.app_url)) ? clean(body.app_url).split("?")[0].split("#")[0] : APP;
  const link = `${base}?coach_invite=${token}`;
  const name = clean(inv.display_name).split(" ")[0] || "there";
  const coach = clean(user?.user_metadata?.full_name || user?.user_metadata?.name) || "Andy";
  const camp = groups[0] as any;
  const note = clean(body.note).slice(0, 1500);
  const subject = camp ? `${camp.name} ${day(camp.from)}–${day(camp.to)}: your McLay Swimming OS access` : "Your McLay Swimming OS coach access";
  // 29 Dec 2026 (Andy: "this could be adapted as the onboard method for coaches and their swimmers longer term, he might
  // want a link to a desktop as well and instructions how to use. Coaches are old school computer is one step phones
  // are another so how to use both"). One email: the join link (it stays the coach's own link on every device once
  // used -- msos-coach-join), then the phone at the pool and the computer for planning, each in a few plain steps.
  const until = esc(new Date(inv.expires_at).toLocaleDateString("en-NZ", { day: "numeric", month: "long", timeZone: "Pacific/Auckland" }));
  const g = camp ? esc(camp.name) : "";
  const sections: { title: string; intro?: string; steps: string[] }[] = [
    { title: "1. Join (once)", steps: [
      `Tap <b>Join McLay Swimming OS</b> above, then <b>Join</b> on the page that opens. That signs you in — there's no password.`,
      `Use it before ${until}. After that first time the same link is <b>yours to keep</b>: open it on any phone, tablet or computer to sign that one in. Keep this email.`,
    ] },
    { title: "2. On your phone — at the pool", intro: "Best for running the session on deck.", steps: [
      `Open the Join link on your phone, then put MSOS on your home screen: <b>Android/Chrome</b> — menu ⋮ → <b>Add to Home screen</b> (or Install app). <b>iPhone</b> — open the link in <b>Safari</b>, Share □↑ → <b>Add to Home Screen</b>, then open MSOS from that icon; if it asks you to sign in, paste your Join link (iPhone keeps a separate sign-in for the icon).`,
      `It works at the pool without signal; anything you record saves on the phone and sends when you're back online.`,
      `<b>Board</b> — today's session, each swimmer's version of the set and their target times. ${camp ? "Use the Camp sessions." : ""}`,
      `<b>Roll</b> — tick who's there. <b>Times</b> — tap a swimmer to record a swim. <b>Capture</b> — a quick note, voice note or video saved against a swimmer.`,
      ...(camp ? [`<b>${g} swimmers</b> (on the Board) — add your swimmers here too if you prefer, typing one a line: <code>Jane Smith, 2011, F, 5:12.3, Free</code>.`] : []),
    ] },
    { title: "3. On a computer — planning", intro: "Easier for anything with a keyboard or a file.", steps: [
      `Open this email on the computer and click <b>Join McLay Swimming OS</b> — same link, it signs the computer in. Use <b>Chrome</b> or <b>Edge</b>. Bookmark the page (Ctrl+D, or ⌘+D on a Mac); in Chrome you can also click the install icon at the right of the address bar so it opens in its own window.`,
      ...(camp ? [`<b>Add your swimmers:</b> on the <b>Board</b> click <b>${g} swimmers</b>. Easiest is a <b>TM Results File</b>: on SwimInfo (swiminfo.co.nz → Results) open a recent meet your swimmers swam, download its "TM Results File" (.zip), choose it here, tick your club and click Add. That brings in names, birth dates and their meet times. Or paste a list, one swimmer a line: <code>Jane Smith, 2011, F, 5:12.3, Free</code> (name, birth year, M/F, T400 time and stroke if you have one).`, `<b>T400s</b> — on the Board, <b>T400 / Times</b>, a box per swimmer.`] : []),
      `<b>Sessions</b> — pick a session from the date at the top of the Board to read it, edit it, and check what each swimmer will do.`,
      `<b>Swimmers</b> — each swimmer's page: their times, training load and what you've been working on.`,
    ] },
  ];
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:580px;color:#123e55;line-height:1.5;font-size:15px">
<p>Hi ${esc(name)},</p>
<p>${esc(coach)} has set you up as a coach on <b>McLay Swimming OS</b>${camp ? ` for <b>${g}</b>, ${esc(day(camp.from))} – ${esc(day(camp.to))}` : ` for ${esc(squads.join(", ") || "the squads you're helping with")}`}. It runs on your phone at the pool and on a computer for planning — same sign-in, same sessions.</p>
${note ? `<p>${esc(note).replace(/\n/g, "<br>")}</p>` : ""}
<p style="margin:22px 0"><a href="${esc(link)}" style="background:#3DD6D0;color:#0A1626;padding:13px 22px;border-radius:999px;text-decoration:none;font-weight:700">Join McLay Swimming OS</a></p>
${sections.map((sec) => `<h3 style="margin:22px 0 4px;font-size:16px">${sec.title}</h3>${sec.intro ? `<p style="margin:0 0 6px;color:#4a6b7c">${sec.intro}</p>` : ""}<ul style="padding-left:18px;margin:0">${sec.steps.map((x) => `<li style="margin-bottom:8px">${x}</li>`).join("")}</ul>`).join("")}
<p style="font-size:13px;color:#4a6b7c;margin-top:22px">You'll see ${camp ? `the ${g} sessions and swimmers` : "the squads you've been given"} and nothing else of the club's. If the button doesn't work, copy this link into the browser:<br>${esc(link)}</p>
<p>Any questions, just reply to this email.</p></div>`;
  const plain = (x: string) => x.replace(/<br>/g, "\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const text = `Hi ${name},\n\n${coach} has set you up as a coach on McLay Swimming OS${camp ? ` for ${camp.name}, ${day(camp.from)} – ${day(camp.to)}` : ""}. It runs on your phone at the pool and on a computer for planning.\n${note ? `\n${note}\n` : ""}\nYour join link (keep it — it works on every device):\n${link}\n\n${sections.map((sec) => `${sec.title}\n${sec.steps.map((x) => `- ${plain(x)}`).join("\n")}`).join("\n\n")}\n\nAny questions, just reply to this email.`;
  const replyTo = EMAIL.test(clean(user?.email)) ? clean(user.email) : undefined;
  try {
    if (VIA === "gmail") {
      const tx = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_PASS } });
      await tx.sendMail({ from: FROM, to, ...(replyTo && replyTo.toLowerCase() !== GMAIL_USER.toLowerCase() ? { replyTo } : {}), subject, html, text });
      try { tx.close(); } catch { /* */ }
    } else {
      const sr = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: FROM, to: [to], ...(replyTo ? { reply_to: replyTo } : {}), subject, html, text }) });
      if (!sr.ok) throw new Error(`Resend ${sr.status}`);
    }
  } catch (e) { return json({ error: `Couldn't send: ${clean((e as Error)?.message || e).slice(0, 200)}` }, 502); }
  await fetch(`${SUPABASE_URL}/rest/v1/msos_email_log`, { method: "POST", headers: { ...svc, Prefer: "return=minimal" }, body: JSON.stringify([{ organisation_id: org, kind: "coach_invite", subject, recipient_count: 1, status: "sent", sent_by: user?.id || null }]) }).catch(() => {});
  return json({ sent: true, to });
});
