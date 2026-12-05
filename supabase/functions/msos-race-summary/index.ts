// McLay Swimming OS — a short coach's summary of one talked-through race (5 Dec 2026).
//
// Andy, after Seth's 800: "We don't need to keep track of everything I've said ... What I want reported on the race,
// tied to the swimmer and the coaches, is a summary ... Seth raced his 800 free. We noticed stroke length was changing
// ... fatigue at this point. This is what we saw with the splits. This is the things that were said ... black and white
// rather than a whole page long of just garbage."
//
// Input is what the app already worked out (engines/meet-race-report.js: splits, totals, rates, what was said). The
// model only writes it up. It may not add a number, a time, an observation or a cause that isn't in the input; the app
// checks every number in the reply against the input and falls back to its own plain summary if one doesn't match.

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const OPENAI_KEY = Deno.env.get("OPENAI_API_KEY") || "";
const MODEL = Deno.env.get("MSOS_RACE_SUMMARY_MODEL") || "gpt-4.1";

const SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["summary", "pacing", "technique", "focus"],
  properties: {
    summary: { type: "string" },
    pacing: { type: "string" },
    technique: { type: "array", items: { type: "string" } },
    focus: { type: "array", items: { type: "string" } },
  },
};

const RULES = `You write a short post-race note for swim coaches, from a coach's spoken commentary during the race.
Write like a coach talking to another coach: plain, direct, NZ English. No fluff, no praise padding.

- summary: 1-2 sentences. Who, what race, final time if given, and the one thing that mattered most.
- pacing: 1-2 sentences on how the race was split, using ONLY the splits/totals/halves provided. Say where it held,
  where it dropped off, how it finished. Splits marked calc were worked out, not spoken — fine to use, don't call them spoken.
- technique: up to 4 short points of what the coach said they saw (stroke, kick, breathing, body line, rate). Combine
  repeats into one point. Use the coach's meaning, shortened.
- focus: up to 3 short things to work on, ONLY if the coach said them or plainly implied them. Otherwise [].

Hard rules:
- Every number you write must appear in the input exactly. Never calculate a new number, never round.
- Never add an observation, cause or judgement the coach didn't make. If you link a split pattern to what the coach said
  (e.g. rate went up but connection was lost), only do it when the coach said both.
- Leave out filler, repeats, garbled bits and anything about other swimmers.`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" } });
}
function outputText(data: any) {
  if (typeof data?.output_text === "string") return data.output_text;
  const parts: string[] = [];
  for (const item of data?.output || []) for (const p of item?.content || []) if (p?.type === "output_text") parts.push(p.text);
  return parts.join("\n");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  try {
    if (!OPENAI_KEY) throw new Error("OPENAI_API_KEY is not configured.");
    const body = await req.json().catch(() => ({}));
    const race = body?.race;
    if (!race || typeof race !== "object") throw new Error("No race supplied.");
    const r = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.2,
        input: [
          { role: "developer", content: [{ type: "input_text", text: RULES }] },
          { role: "user", content: [{ type: "input_text", text: `RACE (JSON):\n${JSON.stringify(race).slice(0, 20000)}` }] },
        ],
        text: { format: { type: "json_schema", name: "race_summary", strict: true, schema: SCHEMA } },
      }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data?.error?.message || `Summary failed (${r.status})`);
    const t = outputText(data);
    if (!t) throw new Error("No summary returned");
    return json({ ...JSON.parse(t), model: data.model || MODEL });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
});
