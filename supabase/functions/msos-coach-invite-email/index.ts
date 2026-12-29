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
const day = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-NZ", { weekday: "short", day: "numeric", month: "short", timeZone: "Pacific/Auckland" });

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
  const steps: string[] = [
    `<b>Open the link on your phone</b> and tap <b>Join</b>. It signs you in — no password to remember. The link is just for you and works until ${esc(new Date(inv.expires_at).toLocaleDateString("en-NZ", { day: "numeric", month: "long", timeZone: "Pacific/Auckland" }))}.`,
    `<b>Add it to your home screen</b> (Chrome menu → Add to Home screen, or Safari Share → Add to Home Screen) so it opens like an app and works at the pool without signal.`,
  ];
  if (camp) steps.push(
    `<b>Add your swimmers:</b> on the <b>Board</b>, tap <b>${esc(camp.name)} swimmers</b>. Either choose a <b>TM Results File</b> (.zip or .hy3 — the "TM Results File" from SwimInfo for a recent meet your swimmers swam), tick your club and tap Add, which brings in names, birth dates and their times; or type them, one swimmer a line:<br><code>Jane Smith, 2011, F, 5:12.3, Free</code><br>(name, birth year, M/F, then their T400 time and stroke if you have one).`,
    `<b>T400s</b> you don't have yet can go in any time on the Board under <b>T400 / Times</b>.`,
  );
  steps.push(`<b>At the pool:</b> the session is on the <b>Board</b> — each swimmer's version of the set and their target times. <b>Roll</b> is who's there, <b>Times</b> records swims, <b>Capture</b> saves a note or video against a swimmer.`);
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;color:#123e55;line-height:1.45">
<p>Hi ${esc(name)},</p>
<p>${esc(coach)} has given you coach access to <b>McLay Swimming OS</b>${camp ? ` for <b>${esc(camp.name)}</b>, ${esc(day(camp.from))} – ${esc(day(camp.to))}` : ` for ${esc(squads.join(", ") || "the squads you're helping with")}`}.</p>
${note ? `<p>${esc(note).replace(/\n/g, "<br>")}</p>` : ""}
<p style="margin:22px 0"><a href="${esc(link)}" style="background:#3DD6D0;color:#0A1626;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:700">Join McLay Swimming OS</a></p>
<ol style="padding-left:18px">${steps.map((s) => `<li style="margin-bottom:10px">${s}</li>`).join("")}</ol>
<p style="font-size:13px;color:#4a6b7c">You'll see ${camp ? `the ${esc(camp.name)} sessions and swimmers` : "the squads you've been given"}, nothing else of the club's. ${camp ? `This access is for ${esc(camp.name)} only.` : ""} If the button doesn't work, copy this into your phone's browser:<br>${esc(link)}</p>
<p>Any questions, just reply to this email.</p></div>`;
  const text = `Hi ${name},\n\n${coach} has given you coach access to McLay Swimming OS${camp ? ` for ${camp.name}, ${day(camp.from)} – ${day(camp.to)}` : ""}.\n${note ? `\n${note}\n` : ""}\nOpen this on your phone and tap Join:\n${link}\n\n${steps.map((s, i) => `${i + 1}. ${s.replace(/<br>/g, "\n").replace(/<[^>]+>/g, "")}`).join("\n\n")}\n\nAny questions, just reply to this email.`;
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
