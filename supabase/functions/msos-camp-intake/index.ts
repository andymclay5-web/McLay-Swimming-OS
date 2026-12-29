// MSOS camp intake (29 Dec 2026). Andy: "Can we send an invite to Shane for camp to add his swimmers details and t400
// results, tm file or database info so it's live for camp".
//
// One job: put a visiting coach's swimmers into a camp group. Two ways in:
//   read {file_b64,name}            a TM Results File (.zip/.hy3) -> the clubs and swimmers in it, nothing saved
//   add  {file_b64,name,keys[],home_club}  the chosen swimmers from that file become camp visitors, with their results
//   add_manual {swimmers:[{name,dob|birth_year,sex}],home_club}  typed in by hand
// Every swimmer made here is a visitor (is_visitor, visitor_home_club) in squad = the group name, in the group with its
// dates. It never changes a swimmer who already belongs to the club: a name in the file that matches one of ours is
// reported as "already here" and left alone.
// Who may call: the head coach, or a coach whose assigned squads include the group and who may add session
// participants, while the group is on (up to its last day + 1).
import { createClient } from "npm:@supabase/supabase-js@2";
import "./results-hy3.js";
// deno-lint-ignore no-explicit-any
const R: any = (globalThis as any).MSOS4.resultsFile;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" } });
function envJsonKey(name: string) { try { const p = JSON.parse(Deno.env.get(name) || "{}"); return p.default || Object.values(p)[0] || ""; } catch { return ""; } }
const nzToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Auckland" }).format(new Date());
const addDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const clean = (s: unknown, n = 80) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const slug = (s: string) => R.norm(s).replace(/ /g, "-").slice(0, 40) || "swimmer";
const hex = () => [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, "0")).join("");
async function sha(s: string) { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 32); }
const bytesOf = (b64: string) => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
const sexOf = (s: unknown) => { const t = String(s || "").trim().toUpperCase()[0]; return t === "M" || t === "F" ? t : null; };

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL") || "";
    const anon = Deno.env.get("SUPABASE_ANON_KEY") || envJsonKey("SUPABASE_PUBLISHABLE_KEYS");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || envJsonKey("SUPABASE_SECRET_KEYS");
    const admin = createClient(url, String(service), { auth: { persistSession: false } });
    const body = await req.json().catch(() => ({}));
    const org = String(body.organisation_id || ""), group = clean(body.group || "Camp", 40);
    if (!/^[0-9a-f-]{36}$/i.test(org)) return json({ error: "organisation_id required" }, 400);
    const auth = req.headers.get("Authorization") || ""; if (!auth.startsWith("Bearer ")) return json({ error: "Sign in first." }, 401);
    const user = createClient(url, String(anon), { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });
    const { data: u } = await user.auth.getUser(); const uid = u?.user?.id; if (!uid) return json({ error: "Sign in first." }, 401);
    const { data: owner } = await user.rpc("mclay_is_owner", { target_org: org });
    // the group and its dates, from the swimmers already in it
    const { data: athletes } = await admin.from("athletes").select("id,full_name,date_of_birth,membership_number,active,is_visitor,membership_type,squad,source_profile").eq("organisation_id", org);
    let from = "", to = "";
    for (const a of athletes || []) for (const g of (Array.isArray(a.source_profile?.msos_groups) ? a.source_profile.msos_groups : [])) if (R.norm(g?.name) === R.norm(group)) { if (g.from && (!from || g.from < from)) from = g.from; if (g.to && g.to > to) to = g.to; }
    if (!from || !to) return json({ error: `There is no "${group}" group with dates yet.` }, 400);
    if (!owner) {
      const { data: m } = await admin.from("organisation_members").select("assigned_squads,permissions,active").eq("organisation_id", org).eq("user_id", uid).maybeSingle();
      const assigned = (m?.assigned_squads || []).some((s: string) => R.norm(s) === R.norm(group));
      if (!m || m.active === false || !assigned || m.permissions?.add_session_participants !== true) return json({ error: `Only the head coach or a ${group} coach can add ${group} swimmers.` }, 403);
      if (nzToday() > addDays(to, 1)) return json({ error: `${group} finished on ${to}.` }, 403);
    }
    const homeClub = clean(body.home_club || "", 60);
    const action = String(body.action || "");
    const ours = (athletes || []).filter((a: any) => !a.is_visitor || String(a.membership_type || "").toLowerCase() === "regular");
    const campVisitors = (athletes || []).filter((a: any) => a.is_visitor && R.norm(a.squad) === R.norm(group));
    const matchOurs = R.matcher(ours), matchCamp = R.matcher(campVisitors);
    const groupEntry = { name: group, from, to };
    async function create(p: { name: string; dob: string | null; precision: string; sex: string | null; reg?: string | null; club?: string | null; s?: any }) {
      const row: any = { id: `ath-${slug(p.name)}-${hex()}`, organisation_id: org, full_name: p.name, squad: group, active: true, is_visitor: true, visitor_home_club: homeClub || p.club || null, membership_type: "camp", membership_number: p.reg || null,
        date_of_birth: p.dob, date_of_birth_precision: p.precision, sex: p.sex, primary_club_name: homeClub || p.club || null, current_s_class: p.s?.s || null, current_sb_class: p.s?.sb || null, current_sm_class: p.s?.sm || null,
        created_by: uid, source_profile: { msos_groups: [groupEntry], camp_intake: { by: uid, at: new Date().toISOString() } }, updated_at: new Date().toISOString() };
      const { error } = await admin.from("athletes").insert(row); if (error) throw new Error(`Adding ${p.name}: ${error.message}`);
      campVisitors.push(row); return row;
    }

    if (action === "add_manual") {
      const list = Array.isArray(body.swimmers) ? body.swimmers.slice(0, 80) : []; const added: any[] = [], already: any[] = [];
      for (const s of list) {
        const name = clean(s.name, 60); if (!name || name.split(" ").length < 2) continue;
        let dob: string | null = null, precision = "day";
        if (/^\d{4}-\d{2}-\d{2}$/.test(String(s.dob || ""))) dob = String(s.dob); else if (/^(19|20)\d{2}$/.test(String(s.birth_year || ""))) { dob = `${s.birth_year}-01-01`; precision = "year"; }
        const parts = name.split(" "), sw = { first: parts.slice(0, -1).join(" "), last: parts.at(-1), preferred: "", dob: precision === "day" ? dob : null, regId: "" };
        const mine = matchOurs(sw); if (mine) { already.push({ name, athlete_id: mine.athlete.id, ours: true }); continue; }
        const dup = matchCamp(sw); if (dup) { already.push({ name, athlete_id: dup.athlete.id }); continue; }
        added.push(await create({ name, dob, precision, sex: sexOf(s.sex) }));
      }
      return json({ added, already, group: groupEntry });
    }

    if (action !== "read" && action !== "add") return json({ error: "Unknown action" }, 400);
    const b64 = String(body.file_b64 || ""); if (!b64) return json({ error: "No file" }, 400);
    const bytes = bytesOf(b64); if (bytes.length > 15_000_000) return json({ error: "File too large" }, 413);
    const parsed = await R.read(bytes, clean(body.name, 120));
    const okSwims = (k: string) => parsed.results.filter((x: any) => x.swimmer.key === k && x.status === "OK").length;
    const who = (sw: any) => { const o = matchOurs(sw); if (o) return { state: "ours", athlete: o.athlete }; const c = matchCamp(sw); if (c) return { state: "camp", athlete: c.athlete }; return { state: "new", athlete: null }; };
    if (action === "read") {
      const clubs = new Map<string, any>();
      const swimmers = parsed.swimmers.map((s: any) => { const w = who(s); const c = clubs.get(s.teamCode) || clubs.set(s.teamCode, { code: s.teamCode, name: s.teamName, count: 0 }).get(s.teamCode); c.count++;
        return { key: s.key, name: `${s.preferred || s.first} ${s.last}`.trim(), dob: s.dob, sex: s.sex, club: s.teamCode, swims: okSwims(s.key), state: w.state, athlete_name: w.athlete?.full_name || null }; });
      return json({ meet: parsed.meet, clubs: [...clubs.values()].sort((a, b) => b.count - a.count), swimmers });
    }
    // add: chosen swimmers -> camp visitors, then their results
    const keys = new Set((Array.isArray(body.keys) ? body.keys : []).map(String)); if (!keys.size) return json({ error: "Choose the swimmers to add" }, 400);
    const chosen = parsed.swimmers.filter((s: any) => keys.has(String(s.key)));
    const added: any[] = [], already: any[] = [], target = new Map<string, any>();
    for (const s of chosen) {
      const w = who(s);
      if (w.state === "ours") { already.push({ name: w.athlete.full_name, athlete_id: w.athlete.id, ours: true }); continue; }
      if (w.state === "camp") { target.set(s.key, w.athlete); already.push({ name: w.athlete.full_name, athlete_id: w.athlete.id }); continue; }
      const row = await create({ name: `${s.preferred || s.first} ${s.last}`.trim(), dob: s.dob, precision: "day", sex: sexOf(s.sex), reg: s.regId || null, club: s.teamName || s.teamCode || null, s: s.classes });
      added.push(row); target.set(s.key, row);
    }
    // the meet, then the swims (same shape and de-duplication as the results sync)
    const course = parsed.meet.course || parsed.results[0]?.course || "";
    let meetId: string | null = null;
    { const q = await admin.from("meets").select("id").eq("organisation_id", org).ilike("meet_name", parsed.meet.name).eq("start_date", parsed.meet.start).eq("course", course).maybeSingle();
      if (q.data) meetId = q.data.id; else { const ins = await admin.from("meets").insert({ organisation_id: org, meet_name: parsed.meet.name, start_date: parsed.meet.start, end_date: parsed.meet.end, course, venue: parsed.meet.facility || null, country: "NZL", governing_body: "Hy-Tek results file (camp intake)", source_file: `camp:${clean(body.name, 120)}` }).select("id").single(); meetId = ins.data?.id || null; } }
    const fileKey = `camp:${clean(body.name, 120)}:${await sha(b64)}`; const rows: any[] = [];
    for (const r of parsed.results) {
      const a = target.get(r.swimmer.key); if (!a || !r.distance || !r.stroke || !r.course || !["OK", "DQ", "DNF"].includes(r.status)) continue;
      const sec = r.timeSec ? Math.round(r.timeSec * 100) / 100 : null, date = r.date || parsed.meet.start;
      rows.push({ organisation_id: org, meet_id: meetId, athlete_id: a.id, raw_swimmer_name: `${r.swimmer.first} ${r.swimmer.last}`.trim(), club_code: r.swimmer.teamCode || null, club_name: r.swimmer.teamName || null,
        result_date: date, age_at_meet: r.swimmer.age, sex: r.swimmer.sex || null, course: r.course, distance: r.distance, stroke: r.stroke, round: r.round || null,
        result_time_text: r.status === "OK" ? r.timeText : r.status, result_time_seconds: r.status === "OK" ? sec : null, official_place: r.place || null, result_status: r.status,
        s_class: r.swimmer.classes?.s || null, sb_class: r.swimmer.classes?.sb || null, sm_class: r.swimmer.classes?.sm || null, relay_result: false, relay_leadoff: false, intermediate_split: false, official_result: true, source_file: fileKey.slice(0, 300),
        source_row_key: `${parsed.fileName}|${r.swimmer.key}|${r.event}|${r.round}`, dedupe_key: await sha(`${org}|${a.id}|${String(parsed.meet.name).toLowerCase()}|${date}|${r.course}|${r.distance}|${r.stroke}|${r.round}|${r.status}|${sec}`),
        match_confidence: "camp_intake", approved: true, approved_at: new Date().toISOString(), date_precision: "day", splits: r.splits?.length ? r.splits : null });
    }
    for (let i = 0; i < rows.length; i += 400) { const { error } = await admin.from("race_results").upsert(rows.slice(i, i + 400), { onConflict: "organisation_id,dedupe_key", ignoreDuplicates: true }); if (error) throw new Error(`Saving results: ${error.message}`); }
    return json({ added, already, swims: rows.length, meet: parsed.meet.name, group: groupEntry });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
