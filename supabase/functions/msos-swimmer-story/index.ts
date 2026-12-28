// McLay Swimming OS — a swimmer's story, written from the coach's own notes (28 Dec 2026).
//
// Andy: "At the moment we've got the feedback is just all of the notes scattered everywhere. I kind of want interpretation
// of that feedback to tell a story that ties to the swimmer ... This is what we have been working on, this is what we are
// working on now, from the information that we've actually created." / "I would like ai write ups that are interpretation
// of the feedback that I don't have to double check."
//
// So the model only groups and words what the notes already say, and the server throws away anything it can't trace:
//  - every sentence must cite the notes it comes from, by id; a sentence citing nothing real is dropped
//  - every number in a sentence (times, splits, rates, counts) must appear in the notes it cites, exactly
//  - no other swimmer's name, as a capitalised name (the app sends the squad's first names to check against, never their notes)
//  - none of "bad", "poor", "wrong", "failed", "lazy", "weak"
//  - a theme left with no sentences is dropped
//  - "now" or "earlier" is decided here from the dates of the cited notes, not by the model
//  - then a second, separate check reads each sentence beside only the notes it cites and drops anything they don't say
// What survives is stored with its sources so the app can show where each line came from.

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const OPENAI_KEY = Deno.env.get("OPENAI_API_KEY") || "";
const MODEL = Deno.env.get("MSOS_SWIMMER_STORY_MODEL") || "gpt-4.1";
const NOW_DAYS = 28;

const RULES = `You turn a swim coach's notes about ONE swimmer into a short story for that swimmer to read.
Write as their coach talking to them: "you" and "we" ("we've been working on…"), in plain words a 12–18 year old swimmer
uses. Warm, direct, specific. No app or science jargon. Vary the wording; don't start every sentence the same way.

Group the notes into 2–5 themes (for example: keeping your body still, pacing your distance races, walls and underwater,
your catch and pull, breathing, starts, turns, race skills). A theme's title is 2–5 plain words.
For each theme write 1–4 sentences that tell how it has gone over time: where it started, what has improved (use the
coach's positive notes), and the latest thing to work on. Then write "next": 1–3 sentences on what to focus on now, taken
from the most recent notes.

Hard rules — a sentence that breaks one is thrown away:
- Every sentence lists in "sources" the ids of the notes it is based on. Only use ids that are in the input.
- Say only what the notes say. Never add a cause, a judgement, praise, a number or a detail that is not in the cited notes.
- Any number you write (time, split, stroke rate, count) must be copied exactly from a cited note. Do not write dates.
- Never mention any other swimmer. Never use the words bad, poor, wrong, failed, lazy or weak.
- Notes that are only a label (like "Free" or "Dive 15 max") on a clip can be cited as "your clip" but say nothing new.
- Keep the coach's point. When a note says what mattered ("Main thing was…", "Most important was…", "Need to…"), use that,
  not your own reading of a list of splits or stroke rates. Never describe a trend from raw numbers yourself.
- Never turn something to work on into praise, or praise into something to work on. Never leave out a work-on the notes name.
- Never add a condition or emphasis the note doesn't have: no "when you focus", "when you hold it", "when you get tired",
  "especially", "always", "every time", "really". Copy the coach's own words where you can.
- If the notes are thin, write less. An empty theme list is fine.`;

// Second pass (28 Dec 2026): a separate check reads each sentence next to ONLY the notes it cites and answers whether
// those notes say it -- same meaning, nothing added, nothing turned around. A sentence it can't confirm is dropped.
const CHECK_RULES = `You check sentences written for a swimmer against the coach's notes they cite.
For each sentence answer supported=true only if the cited notes clearly say the same thing: no added detail, cause or
praise, no softened or reversed point (e.g. a note saying the rate went up but connection dropped is NOT "rate stayed
consistent"), no claim about a trend the notes don't state, no added condition or emphasis ("great bodyline" is NOT "great
bodyline when you hold it"; "strong kick" is NOT "strong kick when you focus"), no points from different races or days
joined as if they were one. If in doubt, supported=false. Give a short reason.`;
const CHECK_SCHEMA = {
  type: "object", additionalProperties: false, required: ["checks"],
  properties: { checks: { type: "array", items: { type: "object", additionalProperties: false, required: ["i", "supported", "reason"],
    properties: { i: { type: "integer" }, supported: { type: "boolean" }, reason: { type: "string" } } } } },
};
async function ask(rules: string, user: string, name: string, schema: unknown) {
  const r = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: MODEL, temperature: 0, input: [
      { role: "developer", content: [{ type: "input_text", text: rules }] },
      { role: "user", content: [{ type: "input_text", text: user }] },
    ], text: { format: { type: "json_schema", name, strict: true, schema } } }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.error?.message || `Story failed (${r.status})`);
  const t = outputText(data);
  if (!t) throw new Error("No reply returned");
  return { out: JSON.parse(t), model: data.model || MODEL };
}
async function factCheck(story: any, notes: Note[]) {
  const byId = new Map(notes.map((n) => [n.id, n]));
  const all: { text: string; sources: string[] }[] = [...story.themes.flatMap((t: any) => t.sentences), ...story.next];
  if (!all.length) return story;
  const items = all.map((x, i) => ({ i, sentence: x.text, notes: x.sources.map((id) => byId.get(id)?.text || "") }));
  const { out } = await ask(CHECK_RULES, `SENTENCES WITH THEIR CITED NOTES (JSON):\n${JSON.stringify(items)}`, "story_check", CHECK_SCHEMA);
  const ok = new Set<number>((out?.checks || []).filter((c: any) => c?.supported === true).map((c: any) => Number(c.i)));
  const keep = new Set(all.filter((_, i) => ok.has(i)));
  for (const c of out?.checks || []) if (c?.supported !== true && all[c?.i]) story.dropped.push(`unsupported (${c.reason}): ${all[c.i].text}`);
  story.themes = story.themes.map((t: any) => ({ ...t, sentences: t.sentences.filter((x: any) => keep.has(x)) })).filter((t: any) => t.sentences.length);
  story.next = story.next.filter((x: any) => keep.has(x));
  return story;
}

const SENT = {
  type: "object", additionalProperties: false, required: ["text", "sources"],
  properties: { text: { type: "string" }, sources: { type: "array", items: { type: "string" } } },
};
const SCHEMA = {
  type: "object", additionalProperties: false, required: ["themes", "next"],
  properties: {
    themes: { type: "array", items: { type: "object", additionalProperties: false, required: ["title", "sentences"],
      properties: { title: { type: "string" }, sentences: { type: "array", items: SENT } } } },
    next: { type: "array", items: SENT },
  },
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" } });
}
function outputText(data: any) {
  if (typeof data?.output_text === "string") return data.output_text;
  const parts: string[] = [];
  for (const item of data?.output || []) for (const p of item?.content || []) if (p?.type === "output_text") parts.push(p.text);
  return parts.join("\n");
}
const BANNED = /\b(bad|poor|wrong|failed|fail|lazy|weak)\b/i;
const NUM = /\d+(?:[.:]\d+)*/g;
// Conditions and emphasis the model likes to add; kept only when the cited note itself says them.
const ADDED = ["when you focus", "when you hold it", "when you get tired", "when tired", "especially", "always", "every time", "really", "when you concentrate"];

type Note = { id: string; date: string; text: string; kind?: string; set?: string };

function verify(raw: any, notes: Note[], others: string[], today: string) {
  const byId = new Map(notes.map((n) => [String(n.id), n]));
  const otherRe = others.length ? new RegExp(`\\b(${others.map((o) => o.replace(/[^\p{L}'-]/gu, "")).filter(Boolean).join("|")})\\b`, "u") : null;
  const dropped: string[] = [];
  const ok = (s: any) => {
    const text = String(s?.text || "").trim();
    const src: string[] = [...new Set<string>((s?.sources || []).map((x: unknown) => String(x)))].filter((id) => byId.has(id));
    if (!text || !src.length) { dropped.push(`no source: ${text}`); return null; }
    const pool = src.map((id) => `${byId.get(id)!.text} ${byId.get(id)!.set || ""}`).join(" ");
    for (const n of text.match(NUM) || []) if (!pool.includes(n)) { dropped.push(`number ${n} not in notes: ${text}`); return null; }
    if (BANNED.test(text)) { dropped.push(`word: ${text}`); return null; }
    const low = pool.toLowerCase();
    for (const ph of ADDED) if (text.toLowerCase().includes(ph) && !low.includes(ph)) { dropped.push(`added "${ph}": ${text}`); return null; }
    if (otherRe && otherRe.test(text)) { dropped.push(`other swimmer: ${text}`); return null; }
    return { text, sources: src };
  };
  const cut = new Date(new Date(today + "T12:00:00Z").getTime() - NOW_DAYS * 864e5).toISOString().slice(0, 10);
  const themes = [];
  for (const t of raw?.themes || []) {
    const sentences = (t?.sentences || []).map(ok).filter(Boolean) as { text: string; sources: string[] }[];
    if (!sentences.length) continue;
    const dates = sentences.flatMap((s) => s.sources.map((id) => byId.get(id)!.date)).filter(Boolean).sort();
    themes.push({ title: String(t.title || "").trim().slice(0, 60), sentences, since: dates[0] || "", latest: dates[dates.length - 1] || "",
      status: (dates[dates.length - 1] || "") >= cut ? "now" : "earlier" });
  }
  themes.sort((a, b) => (a.status === b.status ? b.latest.localeCompare(a.latest) : a.status === "now" ? -1 : 1));
  const next = (raw?.next || []).map(ok).filter(Boolean);
  return { themes, next, dropped };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  try {
    if (!OPENAI_KEY) throw new Error("OPENAI_API_KEY is not configured.");
    const body = await req.json().catch(() => ({}));
    const notes: Note[] = (Array.isArray(body?.notes) ? body.notes : [])
      .filter((n: any) => n && n.id && String(n.text || "").trim())
      .map((n: any) => ({ id: String(n.id), date: String(n.date || "").slice(0, 10), text: String(n.text).slice(0, 1500), kind: String(n.kind || ""), set: String(n.set || "").slice(0, 120) }))
      .slice(-80);
    const today = String(body?.today || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const others: string[] = (Array.isArray(body?.others) ? body.others : []).map(String).filter((x: string) => x.length > 1).slice(0, 200);
    const first = String(body?.first_name || "").slice(0, 40);
    if (!notes.length) return json({ themes: [], next: [], dropped: [], model: MODEL });
    // The model sees short ids (n1, n2 …): long capture ids came back mistyped and good sentences were lost.
    const short = notes.map((n, i) => ({ ...n, id: `n${i + 1}` }));
    const back = new Map(short.map((n, i) => [n.id, notes[i].id]));
    const { out, model } = await ask(RULES, `SWIMMER: ${first}\nTODAY: ${today}\nNOTES (JSON, oldest first):\n${JSON.stringify(short)}`, "swimmer_story", SCHEMA);
    const checked = await factCheck(verify(out, short, others.filter((o) => o.toLowerCase() !== first.toLowerCase()), today), short);
    const real = (x: any) => ({ ...x, sources: x.sources.map((id: string) => back.get(id) || id) });
    const sentence = (t: string) => t.split(" ").map((w, i) => (i && /^[A-Z][a-z]+$/.test(w) ? w.toLowerCase() : i ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
    return json({ ...checked, themes: checked.themes.map((t: any) => ({ ...t, title: sentence(t.title), sentences: t.sentences.map(real) })), next: checked.next.map(real), model });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
});
