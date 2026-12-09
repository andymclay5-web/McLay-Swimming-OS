// 9 Dec 2026 (Andy: the swimmer page keeps itself current without the coach's phone). A swimmer's page asks for a
// short-lived link to one clip, photo or voice note shared with them. msos_swimmer_media_path checks -- as the caller
// (device token, or their signed-in account) -- that the capture is shared with that swimmer; only then is the file
// signed. Never lists anything; never signs a path the check did not return.
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
const BUCKET = Deno.env.get("MSOS_MEDIA_BUCKET") || "swimming-media";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let body: { device_token?: string; capture_id?: string } = {};
  try { body = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const capture = String(body.capture_id || "").slice(0, 120);
  if (!capture) return json({ error: "capture_id required" }, 400);
  const auth = req.headers.get("Authorization") || `Bearer ${ANON}`;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/msos_swimmer_media_path`, { method: "POST", headers: { apikey: ANON, Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify({ p_device_token: body.device_token || null, p_capture_id: capture }) });
  const path = r.ok ? await r.json() : null;
  if (!r.ok) return json({ error: "Not allowed" }, 403);
  if (!path || typeof path !== "string") return json({ url: null });
  const s = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/${encodeURIComponent(BUCKET)}/${path}`, { method: "POST", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 3 * 86400 }) });
  if (!s.ok) return json({ url: null });
  const d = await s.json();
  const u = d?.signedURL || d?.signedUrl;
  return json({ url: u ? `${SUPABASE_URL}/storage/v1${u.startsWith("/") ? "" : "/"}${u}` : null });
});
