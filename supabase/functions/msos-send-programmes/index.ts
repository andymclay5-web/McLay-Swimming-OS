// 10 Dec 2026 (Andy: "send individual programs to all swimmers, a squad or a group or individuals in one go", by email).
// The head coach's phone builds each swimmer's own programme (their modifications and targets) and sends them here in
// one go; this function sends one email per swimmer through Resend, replies going to the coach.
//
// Safety: only the club's head coach (mclay_is_owner) can call it; the addresses are looked up HERE from
// public.athlete_contacts for that club -- the phone never sends an address, so this can't be used to email anyone who
// isn't a swimmer or parent on the club's own list. Nothing about the recipients is logged except a count.
// Setup (once): secrets RESEND_API_KEY and MSOS_EMAIL_FROM (e.g. "McLay Swimming <coach@yourdomain>") on the project.
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
const RESEND = Deno.env.get("RESEND_API_KEY") || "";
const FROM = Deno.env.get("MSOS_EMAIL_FROM") || "";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const EMAIL = /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[^@\s,;<>"]+$/;
const clean = (v: unknown) => String(v ?? "").trim();
type Item = { athlete_id?: string; audience?: string; subject?: string; html?: string; text?: string };

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let body: { organisation_id?: string; check?: boolean; reply_to?: string; items?: Item[] } = {};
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

  const ready = !!(RESEND && FROM);
  if (body.check) return json({ ready, from: ready ? FROM : null });
  if (!ready) return json({ error: "not_set_up", message: "Email sending isn't set up yet (RESEND_API_KEY and MSOS_EMAIL_FROM)." }, 503);

  const items = (Array.isArray(body.items) ? body.items : []).slice(0, 100).filter((i) => clean(i.athlete_id) && clean(i.html));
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
    const to = [...new Set(pick.map(clean).filter((e) => EMAIL.test(e)).map((e) => e.toLowerCase()))];
    if (!to.length) { results.push({ athlete_id: id, status: "no_address", recipients: 0 }); continue; }
    outgoing.push({ item, to });
  }

  const logs: Record<string, unknown>[] = [];
  if (outgoing.length) {
    const payload = outgoing.map(({ item, to }) => ({ from: FROM, to, ...(replyTo ? { reply_to: replyTo } : {}), subject: clean(item.subject).slice(0, 200) || "Your training programme", html: String(item.html).slice(0, 400000), ...(item.text ? { text: String(item.text).slice(0, 100000) } : {}) }));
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
