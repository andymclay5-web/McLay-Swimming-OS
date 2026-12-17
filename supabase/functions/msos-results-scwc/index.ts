// MSOS results: Swimming Canterbury West Coast adapter (18 Dec 2026). Andy: "Can we add that it checks swim Canterbury for results as well
// as swiminfo" -- Canterbury club meets (Jasi, Aquagym Challenge, Triton, Selwyn...) are often only posted on wearescwc.org/season-results.
//
// One job: find Team Manager results files on that page and hand each one to the existing importer (msos-results-sync, action upload), which
// owns matching swimmers and writing results. Nothing is written here. Skips a file already read (files from the last 10 days are offered again,
// so a corrected one is picked up), a file SwimInfo already gave us, and a meet already loaded by hand.
// Called only by the daily job: x-msos-cron secret, checked in the database, same as msos-results-sync.
import { createClient } from "npm:@supabase/supabase-js@2";
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json; charset=utf-8" } });
function envJsonKey(name: string) { try { const p = JSON.parse(Deno.env.get(name) || "{}"); return p.default || Object.values(p)[0] || ""; } catch { return ""; } }
const PAGE = "https://wearescwc.org/season-results";
const UA = { "User-Agent": "MSOS results sync (McLay Swimming; once a day)" };
const MONTHS: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
const safe = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
const norm = (s: string) => safe(s).split("/").pop()!.toLowerCase().replace(/\.(zip|hy3)$/i, "").replace(/^meet[^a-z0-9]*results[^a-z0-9]*/i, "").replace(/[^a-z0-9]+/g, "");
const dateOf = (s: string) => { const m = s.match(/(\d{2})([A-Za-z]{3})[a-z]*(20\d\d)/); return m && MONTHS[m[2].toLowerCase()] ? `${m[3]}-${MONTHS[m[2].toLowerCase()]}-${m[1]}` : null; };

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  const started = Date.now();
  try {
    const base = Deno.env.get("SUPABASE_URL") || "";
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || envJsonKey("SUPABASE_SECRET_KEYS");
    const admin = createClient(base, String(service), { auth: { persistSession: false } });
    const cron = req.headers.get("x-msos-cron") || "";
    const { data: ok } = await admin.rpc("msos_results_cron_ok", { p_secret: cron }); if (!cron || !ok) return json({ error: "Not allowed" }, 403);
    const body = await req.json().catch(() => ({})); const org = String(body.organisation_id || ""); if (!/^[0-9a-f-]{36}$/i.test(org)) return json({ error: "organisation_id required" }, 400);
    const days = Math.min(400, Math.max(1, Number(body.days) || 60)), max = Math.min(8, Math.max(1, Number(body.max_files) || 4));
    const iso = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10), cutoff = iso(days), recheck = iso(10), today = iso(-1);
    const r = await fetch(PAGE, { headers: UA }); if (!r.ok) return json({ error: `${r.status} from ${PAGE}` }, 502); const html = await r.text();
    const files = new Map<string, { url: string; name: string; date: string }>();
    for (const m of html.matchAll(/href\s*=\s*["']([^"']+\.(?:zip|hy3)[^"']*)["']/gi)) {
      const url = new URL(m[1].replace(/&amp;/g, "&"), PAGE); if (url.protocol !== "https:" || !/(^|\.)(wearescwc\.org|squarespace\.com)$/.test(url.hostname)) continue;
      const name = safe(url.pathname.split("/").pop() || ""), date = dateOf(name); if (!/results/i.test(name) || !date || date < cutoff || date > today) continue;
      files.set(url.href, { url: url.href, name, date });
    }
    const { data: src } = await admin.from("msos_results_sources").select("url,source,status").eq("organisation_id", org).gte("found_at", new Date(Date.now() - 420 * 86400000).toISOString()).neq("source", "swiminfo-page").limit(5000);
    const read = new Set((src || []).filter((s: any) => s.source === "scwc" && s.status !== "error").map((s: any) => norm(String(s.url).split(":")[1] || ""))), viaSwiminfo = new Set((src || []).filter((s: any) => s.source === "swiminfo").map((s: any) => norm(s.url)));
    const { data: hand } = await admin.from("coach_results").select("meet_name").eq("organisation_id", org).gte("result_date", cutoff).limit(5000);
    const byHand = [...new Set((hand || []).map((h: any) => String(h.meet_name || "").toLowerCase().replace(/[^a-z0-9]+/g, "")).filter((x: string) => x.length > 8))];
    const out: any[] = []; let done = 0;
    for (const f of [...files.values()].sort((a, b) => b.date.localeCompare(a.date))) {
      const n = norm(f.name);
      const skip = viaSwiminfo.has(n) ? "already from SwimInfo" : byHand.some(h => n.startsWith(h as string)) ? "already loaded by hand" : read.has(n) && f.date < recheck ? "already read" : "";
      if (skip) { out.push({ file: f.name, skip }); continue; }
      if (done >= max || Date.now() - started > 90000) { out.push({ file: f.name, skip: "next run" }); continue; } done++;
      try {
        const d = await fetch(f.url, { headers: UA }); if (!d.ok) throw new Error(`${d.status} downloading`); const bytes = new Uint8Array(await d.arrayBuffer()); if (bytes.length > 12_000_000) throw new Error("file too large");
        let bin = ""; for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
        const up = await fetch(`${base}/functions/v1/msos-results-sync`, { method: "POST", headers: { "Content-Type": "application/json", "x-msos-cron": cron }, body: JSON.stringify({ action: "upload", organisation_id: org, name: f.name, source: "scwc", file_b64: btoa(bin) }) });
        out.push({ file: f.name, ...(await up.json()) });
      } catch (e) { out.push({ file: f.name, error: (e as Error).message }); }
    }
    return json({ found: files.size, read: done, files: out });
  } catch (e) { return json({ error: e instanceof Error ? e.message : String(e) }, 500); }
});
