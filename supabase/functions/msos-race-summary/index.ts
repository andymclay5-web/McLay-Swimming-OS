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
// mode "swimmer" (7 Dec 2026): the same note reworded positively for the swimmer; the coach's note is unchanged.
// 13 Dec 2026 (Andy: back-half fading isn't relevant in IM events -- use the race modelling): the app sends model (John
// Pike's race model at the swimmer's final time; an IM read leg by leg) and leaves halves out for an IM.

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
- pacing: 1-2 sentences on how the race was split, using ONLY the splits/totals/halves/model provided. Say where it held,
  where it dropped off, how it finished. Splits marked calc were worked out, not spoken — fine to use, don't call them spoken.
  When model is given (John Pike's race model at this swimmer's own final time), judge the pacing against it: say which
  part was over or under its model split, using its part, split, model and diff exactly as given.
  An IM (model.read_by is "leg") is four different strokes: never compare halves, never call a slower breaststroke or
  backstroke leg a fade or a drop-off — say how each leg went against its own model split.
- technique: up to 4 short points of what the coach said they saw (stroke, kick, breathing, body line, rate). Combine
  repeats into one point. Use the coach's meaning, shortened.
- focus: up to 3 short things to work on, ONLY if the coach said them or plainly implied them. Otherwise [].

Hard rules:
- Every number you write must appear in the input exactly. Never calculate a new number, never round.
- Never add an observation, cause or judgement the coach didn't make. If you link a split pattern to what the coach said
  (e.g. rate went up but connection was lost), only do it when the coach said both.
- Leave out filler, repeats, garbled bits and anything about other swimmers.`;

// 5 Dec 2026 (Andy): "notes from last swims, esp heats preparing for finals or improvement that can be tied to
// training. Last time you raced we noticed this, in training we've worked on this, let's try this, the results were".
// prep: written before the race from the race notes, training sets/focus and notes the app already gathered.
const PREP_SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["last_time", "in_training", "try_this", "evidence"],
  properties: {
    last_time: { type: "string" },
    in_training: { type: "string" },
    try_this: { type: "array", items: { type: "string" } },
    evidence: { type: "array", items: { type: "string" } },
  },
};
const PREP_RULES = `You write the note a coach glances at when a swimmer walks up before their race. It must be readable in
5 seconds. Plain NZ English, coach voice. 6 Dec 2026 (Andy): the first version was too long.

- last_time: ONE short sentence, max 15 words: what was noticed last time they swam this stroke/event (race notes
  marked same_event first), with the time if given. No race notes: the latest time only, e.g. "Last swam 38.79 (PB)."
- in_training: ONE short sentence, max 15 words: the most relevant set or focus from training, with its day.
  Nothing relevant: "".
- try_this: up to 2 race cues, max 6 words each, ONLY from the coach's own work-on/focus points or what they said needs
  fixing. Otherwise [].
- evidence: up to 3 very short confidence facts from the input (e.g. "8 x 50 Fly @100p · Tue", "PB 38.79").

Hard rules: every number must appear in the input exactly; never calculate, never round; never add a cause,
judgement or prediction the coach didn't make; nothing about other swimmers.`;

const PLAN_RULE = `
- If the input has plan (the cues set before the race), add one short sentence to summary on how the race went against
  that plan, ONLY from what the coach said during the race. If the coach said nothing about it, don't mention the plan.`;

// 7 Dec 2026 (Andy: "can we make it change wording to be more positive like can accelerate more through breakout").
// swimmer: the same race note, reworded for the swimmer to read. The coach's own note is never changed.
const SWIMMER_RULES = `You reword a coach's post-race note so the swimmer can read it. Same meaning, said positively.
NZ English, warm but plain, talking to the swimmer as "you". Ages 10-18 read this, so keep words simple.

- summary: 1-2 sentences, keep the event and time exactly; lead with what went well if the note has anything that went well.
- pacing: keep the same facts and numbers; describe drops as places to build ("the third 50 is where there's time to find").
  In an IM never describe a slower breaststroke or backstroke leg as a drop; keep the note's own comparison to the race model.
- technique: the same points in the same order, each one short. Strengths stay strengths. Each fault becomes what you
  can do more of, e.g. "Didn't accelerate through breakout" -> "Can accelerate more through the breakout";
  "Head creeping up, eyes not down" -> "Keep your eyes down to hold your head still".
- focus: the same points in the same order, each a short, positive action ("Get your legs up with the in-sweep").

Hard rules: every number must appear in the input exactly; never add a point, cause, praise or judgement that isn't in
the input; never drop a point; never mention other swimmers; never use the words "bad", "poor", "wrong" or "failed".`;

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
    const prep = body?.mode === "prep";
    const swimmer = body?.mode === "swimmer";
    const r = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.2,
        input: [
          { role: "developer", content: [{ type: "input_text", text: prep ? PREP_RULES : swimmer ? SWIMMER_RULES : RULES + PLAN_RULE }] },
          { role: "user", content: [{ type: "input_text", text: `RACE (JSON):\n${JSON.stringify(race).slice(0, 20000)}` }] },
        ],
        text: { format: { type: "json_schema", name: prep ? "race_prep" : swimmer ? "race_summary_swimmer" : "race_summary", strict: true, schema: prep ? PREP_SCHEMA : SCHEMA } },
      }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data?.error?.message || `Summary failed (${r.status})`);
    const t = outputText(data);
    if (!t) throw new Error("No reply returned");
    return json({ ...JSON.parse(t), model: data.model || MODEL });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
});
