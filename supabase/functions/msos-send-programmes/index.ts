// 10 Dec 2026 (Andy: "send individual programs to all swimmers, a squad or a group or individuals in one go", by email).
// The head coach's phone builds each swimmer's own programme (their modifications and targets) and sends them here in
// one go; this function sends one email per swimmer through Resend, replies going to the coach.
//
// Safety: only the club's head coach (mclay_is_owner) can call it; the addresses are looked up HERE from
// public.athlete_contacts for that club -- the phone never sends an address, so this can't be used to email anyone who
// isn't a swimmer or parent on the club's own list. Nothing about the recipients is logged except a count.
// Setup (once): secrets RESEND_API_KEY and MSOS_EMAIL_FROM (e.g. "McLay Swimming <coach@yourdomain>") on the project.
// 11 Dec 2026 (Andy: "just whatever it needs that I can send an email" -- no domain yet): OR secrets GMAIL_USER and
// GMAIL_APP_PASSWORD (a Google app password, 2-step verification on) -- sent from his own Gmail over SMTP on port 465
// (edge functions can't use 25 or 587). Gmail allows about 500 recipients a day. Gmail wins when both are set.
import nodemailer from "npm:nodemailer@6.9.16";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
const RESEND = Deno.env.get("RESEND_API_KEY") || "";
// The Gmail details come from the function's secrets or, failing that, public.msos_private_settings (RLS on, no
// policies, no grants: only this service-role function can read it -- 11 Dec 2026, the dashboard secret prompt timed out).
let GMAIL_USER = (Deno.env.get("GMAIL_USER") || "").trim();
let GMAIL_PASS = (Deno.env.get("GMAIL_APP_PASSWORD") || "").replace(/\s+/g, "");
const GMAIL_NAME = (Deno.env.get("MSOS_EMAIL_NAME") || "McLay Swimming").trim();
let FROM = "", VIA = "resend";
async function loadMailSettings() {
  if (!(GMAIL_USER && GMAIL_PASS)) {
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/msos_private_settings?select=name,value&name=in.(GMAIL_USER,GMAIL_APP_PASSWORD)`, { headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` } });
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
type Item = { athlete_id?: string; audience?: string; subject?: string; html?: string; text?: string; pdf?: string; pdf_name?: string };
// 15 Dec 2026 (Andy: "can i have the sessions send as a pdf attachment not just the email body?"): the phone may add the
// swimmer's own programme as a PDF (base64, made on the phone from the same pages as the Swimmer PDF). Only a real PDF
// up to 15 MB is attached, under a cleaned file name; anything else is dropped and the email still goes.
const MAX_PDF = 15 * 1024 * 1024;
function pdfOf(item: Item): { filename: string; content: string } | null {
  const b = clean(item.pdf).replace(/\s+/g, "");
  if (!b || b.length > Math.ceil(MAX_PDF * 4 / 3) || !/^[A-Za-z0-9+/]+=*$/.test(b) || !b.startsWith("JVBERi0")) return null; // "%PDF-"
  const name = clean(item.pdf_name).replace(/[^\w .()-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "Programme";
  return { filename: /\.pdf$/i.test(name) ? name : `${name}.pdf`, content: b };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let body: { organisation_id?: string; check?: boolean; test?: boolean; reply_to?: string; items?: Item[] } = {};
  try { body = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const org = clean(body.organisation_id);
  if (!/^[0-9a-f-]{36}$/i.test(org)) return json({ error: "organisation_id required" }, 400);
  const auth = req.headers.get("Authorization") || "";
  if (!auth) return json({ error: "Sign in first" }, 401);

  const who = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON, Authorization: auth } });
  if (!who.ok) return json({ error: "Sign in again" }, 401);
  const user = await who.json();
  const owner = await fetch(`${SUPABASE_URL}/rest/v1/rpc/mclay_is_owner`, { method: "POST", headers: { apikey: ANON, Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify({ target_org: org }) });
  if (!owner.ok || (await owner.json()) !== true) return json({ error: "Only the head coach can send programmes" }, 403);

  await loadMailSettings();
  const ready = VIA === "gmail" ? true : !!(RESEND && FROM);
  if (body.check) return json({ ready, from: ready ? FROM : null, via: ready ? VIA : null });
  if (!ready) return json({ error: "not_set_up", message: "Email sending isn't set up yet (GMAIL_USER and GMAIL_APP_PASSWORD, or RESEND_API_KEY and MSOS_EMAIL_FROM)." }, 503);

  const items = (Array.isArray(body.items) ? body.items : []).slice(0, body.test ? 1 : 100).filter((i) => clean(i.athlete_id) && clean(i.html));
  if (!items.length) return json({ results: [] });
  const replyTo = EMAIL.test(clean(body.reply_to)) ? clean(body.reply_to) : (EMAIL.test(clean(user?.email)) ? clean(user.email) : undefined);

  const ids = [...new Set(items.map((i) => clean(i.athlete_id)))];
  const svc = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };
  const list = ids.map((x) => `"${x.replace(/"/g, "")}"`).join(",");
  const cr = await fetch(`${SUPABASE_URL}/rest/v1/athlete_contacts?organisation_id=eq.${org}&athlete_id=in.(${encodeURIComponent(list)})&select=athlete_id,swimmer_email,parent1_email,parent2_email`, { headers: svc });
  if (!cr.ok) return json({ error: "Could not read contacts" }, 500);
  const contacts = new Map<string, Record<string, string>>((await cr.json()).map((r: Record<string, string>) => [r.athlete_id, r]));

  const results: { athlete_id: string; status: string; recipients: number; error?: string }[] = [];
  const outgoing: { item: Item; to: string[] }[] = [];
  for (const item of items) {
    const id = clean(item.athlete_id), c = contacts.get(id) || {}, aud = clean(item.audience) || "parents";
    const pick = aud === "swimmer" ? [c.swimmer_email] : aud === "both" ? [c.swimmer_email, c.parent1_email, c.parent2_email] : [c.parent1_email, c.parent2_email];
    // A test send goes only to the signed-in head coach, never to a family (11 Dec: "send a test to you first").
    const to = body.test ? (EMAIL.test(clean(user?.email)) ? [clean(user.email).toLowerCase()] : []) : [...new Set(pick.map(clean).filter((e) => EMAIL.test(e)).map((e) => e.toLowerCase()))];
    if (!to.length) { results.push({ athlete_id: id, status: "no_address", recipients: 0 }); continue; }
    outgoing.push({ item, to });
  }

  const logs: Record<string, unknown>[] = [];
  if (outgoing.length && VIA === "gmail") {
    const tx = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_PASS } });
    for (const { item, to } of outgoing) {
      const id = clean(item.athlete_id);
      try {
        const info = await tx.sendMail({ from: FROM, to: to.join(", "), ...(replyTo && replyTo.toLowerCase() !== GMAIL_USER.toLowerCase() ? { replyTo } : {}), subject: clean(item.subject).slice(0, 200) || "Your training programme", html: String(item.html).slice(0, 400000), ...(item.text ? { text: String(item.text).slice(0, 100000) } : {}), ...(pdfOf(item) ? { attachments: [{ filename: pdfOf(item)!.filename, content: pdfOf(item)!.content, encoding: "base64", contentType: "application/pdf" }] } : {}) });
        results.push({ athlete_id: id, status: "sent", recipients: to.length });
        logs.push({ organisation_id: org, athlete_id: id, kind: "programme", subject: clean(item.subject).slice(0, 200), recipient_count: to.length, status: "sent", provider_id: clean(info?.messageId).slice(0, 200) || null, sent_by: user?.id || null });
      } catch (e) {
        const err = clean((e as Error)?.message || e).slice(0, 300);
        results.push({ athlete_id: id, status: "failed", recipients: to.length, error: err });
        logs.push({ organisation_id: org, athlete_id: id, kind: "programme", subject: clean(item.subject).slice(0, 200), recipient_count: to.length, status: "failed", error: err, sent_by: user?.id || null });
      }
    }
    try { tx.close(); } catch { /* */ }
  } else if (outgoing.length) {
    const payload = outgoing.map(({ item, to }) => ({ from: FROM, to, ...(replyTo ? { reply_to: replyTo } : {}), subject: clean(item.subject).slice(0, 200) || "Your training programme", html: String(item.html).slice(0, 400000), ...(item.text ? { text: String(item.text).slice(0, 100000) } : {}), ...(pdfOf(item) ? { attachments: [{ filename: pdfOf(item)!.filename, content: pdfOf(item)!.content }] } : {}) }));
    const sr = await fetch("https://api.resend.com/emails/batch", { method: "POST", headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const sd = await sr.json().catch(() => ({}));
    const ok = sr.ok, ids2: string[] = ok ? (sd?.data || []).map((d: { id?: string }) => d?.id || "") : [];
    const err = ok ? "" : clean(sd?.message || sd?.error || `Resend ${sr.status}`).slice(0, 300);
    outgoing.forEach(({ item, to }, i) => {
      const id = clean(item.athlete_id);
      results.push({ athlete_id: id, status: ok ? "sent" : "failed", recipients: to.length, ...(ok ? {} : { error: err }) });
      logs.push({ organisation_id: org, athlete_id: id, kind: "programme", subject: clean(item.subject).slice(0, 200), recipient_count: to.length, status: ok ? "sent" : "failed", provider_id: ids2[i] || null, error: ok ? null : err, sent_by: user?.id || null });
    });
  }
  for (const r of results) if (r.status === "no_address") logs.push({ organisation_id: org, athlete_id: r.athlete_id, kind: "programme", recipient_count: 0, status: "no_address", sent_by: user?.id || null });
  if (logs.length) await fetch(`${SUPABASE_URL}/rest/v1/msos_email_log`, { method: "POST", headers: { ...svc, Prefer: "return=minimal" }, body: JSON.stringify(logs) }).catch(() => {});
  return json({ results });
});
