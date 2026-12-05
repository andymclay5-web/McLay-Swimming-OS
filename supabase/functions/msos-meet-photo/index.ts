// McLay Swimming OS — read a photographed meet programme page (5 Dec 2026).
//
// Andy at the Jasi Christmas Cracker: six photographed finals pages came back as two pages' worth of jumbled text, with
// boys listed in a girls' event. Cause: programme photos went through transcribe-capture's *training-board* reader
// (gpt-4o-mini, a training-session schema with no idea of heats or lanes). This function is the one owner of reading a
// meet programme page: a strong vision model, a programme-shaped schema, and a hard rule that anything not legible is
// left empty and flagged — never filled in.
//
// Separate from transcribe-capture on purpose, so nothing about voice write-ups changes.

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const OPENAI_KEY = Deno.env.get("OPENAI_API_KEY") || "";
const MODEL = Deno.env.get("MSOS_MEET_PHOTO_MODEL") || "gpt-4.1";
const FALLBACK = Deno.env.get("MSOS_MEET_PHOTO_FALLBACK_MODEL") || "gpt-4o";

const LANE = {
  type: "object", additionalProperties: false,
  required: ["lane", "name", "age", "club", "seed", "unclear"],
  properties: {
    lane: { type: ["integer", "null"] },
    name: { type: "string" },
    age: { type: ["integer", "null"] },
    club: { type: "string" },
    seed: { type: "string" },
    unclear: { type: "boolean" },
  },
};
const SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["session_title", "events", "page_problems"],
  properties: {
    session_title: { type: "string" },
    page_problems: { type: "array", items: { type: "string" } },
    events: {
      type: "array", items: {
        type: "object", additionalProperties: false,
        required: ["event_number", "event_name", "continues_from_previous_page", "heats"],
        properties: {
          event_number: { type: ["integer", "null"] },
          event_name: { type: "string" },
          continues_from_previous_page: { type: "boolean" },
          heats: {
            type: "array", items: {
              type: "object", additionalProperties: false,
              required: ["heat", "label", "start_time", "lanes", "alternates"],
              properties: {
                heat: { type: ["integer", "null"] },
                label: { type: "string" },
                start_time: { type: "string" },
                lanes: { type: "array", items: LANE },
                alternates: { type: "array", items: LANE },
              },
            },
          },
        },
      },
    },
  },
};

const INSTRUCTION = `This is ONE photographed page of a swimming meet programme (HY-TEK / Meet Manager style: events, heats or finals, lanes).
Copy it into the JSON schema exactly as printed. You are a transcriber, not an editor.

Rules:
- Read every event and every heat on the page, top to bottom, left column then right column if the page has columns. Do not stop early.
- event_number and event_name exactly as printed ("Women 12 & Under 50 LC Meter Butterfly").
- If the page starts part-way through an event (lanes before any "Event" heading), use the event_number from any visible header if present, otherwise null, and set continues_from_previous_page=true.
- heat: the heat number. label: anything printed with it ("A - Final", "Finals", "13-14 - Final"). start_time as printed ("02:45 PM"), else "".
- Each lane row: lane number, swimmer name exactly as printed (keep "Last, First" order if that is how it is printed), age, club/team, seed time exactly as printed ("36.02", "6:08.76", "NT").
- Swimmers listed under "Alternates" go in alternates, not lanes.
- NEVER guess. If any part of a row is not clearly legible, put what you can read, leave the rest as "" or null, and set unclear=true. A wrong name is worse than a blank one.
- Never move a swimmer between events or heats, never invent rows, never "fix" spellings, ages or times.
- page_problems: list anything that stopped you reading the whole page (blur, glare, cut-off edge, folded, partly out of frame).
- session_title: a session heading if one is printed (e.g. "Session 3 - Saturday Finals"), else "".`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" } });
}
function b64(bytes: Uint8Array) {
  const out: string[] = [];
  for (let i = 0; i < bytes.length; i += 0x8000) out.push(String.fromCharCode(...bytes.subarray(i, i + 0x8000)));
  return btoa(out.join(""));
}
function outputText(data: any) {
  if (typeof data?.output_text === "string") return data.output_text;
  const parts: string[] = [];
  for (const item of data?.output || []) for (const p of item?.content || []) if (p?.type === "output_text") parts.push(p.text);
  return parts.join("\n");
}
async function read(model: string, imageUrl: string) {
  const r = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      temperature: 0,
      input: [
        { role: "developer", content: [{ type: "input_text", text: "You transcribe swimming meet programmes exactly. Accuracy over completeness: blank and flagged beats guessed." }] },
        { role: "user", content: [{ type: "input_text", text: INSTRUCTION }, { type: "input_image", image_url: imageUrl, detail: "high" }] },
      ],
      text: { format: { type: "json_schema", name: "meet_programme_page", strict: true, schema: SCHEMA } },
    }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.error?.message || `Reader failed (${r.status})`);
  const t = outputText(data);
  if (!t) throw new Error("Reader returned nothing");
  return { page: JSON.parse(t), model: data.model || model };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  try {
    if (!OPENAI_KEY) throw new Error("OPENAI_API_KEY is not configured.");
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size < 2000) throw new Error("No page photo was received.");
    const url = `data:${file.type || "image/jpeg"};base64,${b64(new Uint8Array(await file.arrayBuffer()))}`;
    let out;
    try { out = await read(MODEL, url); }
    catch (e) { if (!FALLBACK || FALLBACK === MODEL) throw e; out = await read(FALLBACK, url); }
    return json({ ...out.page, model: out.model });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
});
