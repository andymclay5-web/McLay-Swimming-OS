import { createClient } from "npm:@supabase/supabase-js@2";

// 20 Oct 2026 (Andy): dictated sessions should come back understanding his own lingo, the way his long ChatGPT
// history does. Two changes from the deployed v10 source, nothing else:
//  1. Default transcription model is now gpt-4o-transcribe (the full-quality model he chose on 2 Oct; the source was
//     handed over then but never deployed). An OPENAI_TRANSCRIBE_MODEL secret still overrides it.
//  2. COACH_LINGO (Andy's glossary + dictation edge cases, from his ChatGPT session-formatter prompt) is added to the
//     session interpretation instructions and the vocabulary list.
//
// 7 Dec 2026 (Andy, poolside with three coaches: "the voice notes are not transcribing ... the transcription of
// those voice notes needs to actually just be bullet point notes rather than the whole transcription of that set"):
//  3. iPhones record audio/mp4, but every app path named the upload "*.webm". OpenAI goes by the file extension, so
//     every iPhone voice note was refused (400). The upload is now renamed from its real type before it is sent.
//  4. purpose "coach_voice_note" returns `notes`: a few short bullet points of what the coach observed, alongside the
//     full transcript (kept as evidence). Nothing is invented; names, times and numbers stay as spoken.
//  5. (Andy: "coaches can speak frankly, Luke did a shit turn ...") the coach bullets keep the frank meaning; the same
//     call returns swimmer_notes, the same points in positive swimmer wording, which swimmer and TV views show.
//  6. (Andy: "the coach end can show the clean positive version too. Over time we might find the coach language
//     changing") the clean positive version is the note everyone sees; the coach's own words are kept as evidence.
//     action "clean_note" does the same for typed notes (spelling fixed, shorthand read for meaning).
//  7. (Andy, 8 Dec: talk on the Board mid-set) a voice note also returns `swimmers` (each named swimmer with the swim
//     times called for them) and `stroke_rates` ("stroke rate Ava, one, two, three" timed from the audio itself).

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const BUCKET = Deno.env.get("MCLAY_MEDIA_BUCKET") || "swimming-media";
const OPENAI_KEY = Deno.env.get("OPENAI_API_KEY") || "";
const TRANSCRIBE_MODEL = Deno.env.get("OPENAI_TRANSCRIBE_MODEL") || "gpt-4o-transcribe";
const TRANSCRIBE_FALLBACK_MODEL = Deno.env.get("OPENAI_TRANSCRIBE_FALLBACK_MODEL") || "whisper-1";
const VISION_MODEL = Deno.env.get("OPENAI_VISION_MODEL") || "gpt-4o-mini";
const TEXT_MODEL = Deno.env.get("OPENAI_STRUCTURE_MODEL") || "gpt-5-mini"; // v3.21.1 intent model
const TEXT_FALLBACK_MODEL = Deno.env.get("OPENAI_STRUCTURE_FALLBACK_MODEL") || "gpt-4o-mini";

const SWIM_VOCABULARY = [
  "McLay Swimming", "IM", "IM order", "freestyle", "backstroke", "breaststroke", "butterfly", "#1 stroke", "Choice",
  "pull buoy", "paddles", "bands", "fins", "snorkel", "kick", "no board", "descend", "build", "drill", "scull",
  "perfect swim", "school work", "minimum stroke count", "underwater", "UW", "breakout", "neck brace", "bodyline",
  "rotation", "hypoxic", "send-off", "on one thirty", "Regeneration", "Reg", "Development", "Dev", "Overload", "OL",
  "Threshold", "Clearance", "race pace", "PB pace", "goal pace", "T400", "time four hundred", "HR", "SCM", "LCM",
  "warm-up", "pre-set", "main set", "post-set", "warm-down", "starts", "turns", "finishes"
].join(", ");

// Andy's own coaching language, so dictation is understood the way he means it.
const COACH_LINGO = `
COACH'S LINGO (McLay Swimming):
#1 or "number one" = the swimmer's own primary/form stroke (keep it as "#1", never guess a stroke). IM = Fly, Back, Breast, Free; "IM order" = that order. Free/Back/Breast/Fly = the four strokes. Choice = swimmer's choice. UW = underwater; breakout = underwater-to-surface transition. Pull, kick, paddles, fins, pull buoy, bands, board, snorkel are equipment only when named; "no board" = kick without a kickboard. Scull = feel-for-water work. Drill = technical drill. Perfect swim / perfect technique = technically precise swimming. School work = isolated technique work. Neck brace = keep the head still. Bodyline = alignment. Rotation = hip/body rotation. Hypoxic 3/5/7 = breathing pattern. Descend / desc 1-4 = each rep faster. Build = faster within the rep. Minimum stroke count = fewest strokes per length.
Energy zones, exactly as spoken: Regeneration (Reg), Development (Dev), Overload (OL), Threshold, Clearance. Race pace / PB pace / goal pace = event pace; "@100 pace" or "100p" means 100 race pace, not a 100m swim. T400 = 400m test anchor. SCM / LCM = short / long course metres.
A rep group that names a stroke and a zone ("4 IM Regeneration, 2 Free Development") is a per-rep pattern of the parent set: keep it in rep_pattern with the zone, and keep the stroke in the instruction.

DICTATION EDGE CASES:
"Six fifties on the minute, no, make that eight" -> 8 x 50 @1:00 (the latest correction wins).
"Four hundreds, twenty rest" -> 4 x 100, 20s rest. "Four hundreds on 1:20" -> 4 x 100 @1:20 (send-off, not rest).
"Six fifties 25 drill 25 swim" -> 6 x 50 with a 25 Drill / 25 Swim breakdown, NOT another 300m.
"Ten by hundred dev" -> 10 x 100 Development, no invented rest.
"400s on ten" -> unclear whether 10s rest or a send-off: mark uncertain and add a warning.
"Five twenty seconds rest" -> unclear (5 x ? or 20s rest?): mark uncertain, never 520 seconds.
"Four hundreds one free one back one breast" -> the fourth stroke is missing: mark uncertain rather than inventing it.
"15 x 100 in three blocks" -> 15 reps in total, not 15 per block.
Rounds containing several sets: each set counts once per round; never add an inner set a second time.
`;

const BLOCK_SCHEMA = {
  type: "array",
  items: {
    type: "object", additionalProperties: false,
    required: ["block_type", "title", "repeat_count", "common_rest_seconds", "notes", "items"],
    properties: {
      block_type: { type: "string", enum: ["warmup","preset","skill","main","pull","kick","test","starts_turns","postset","warmdown","other"] },
      title: { type: "string" },
      repeat_count: { type: "integer" },
      common_rest_seconds: { type: ["number","null"] },
      notes: { type: "string" },
      items: { type: "array", items: {
        type: "object", additionalProperties: false,
        required: ["raw","kind","counts_distance","reps","distance","cycle","rest_seconds","stroke","zone","rep_pattern","equipment","start_type","pace_distance","instruction","uncertain"],
        properties: {
          raw: { type: "string" },
          kind: { type: "string", enum: ["work","cue"] },
          counts_distance: { type: "boolean" },
          reps: { type: ["integer","null"] },
          distance: { type: ["number","null"] },
          cycle: { type: "string" },
          rest_seconds: { type: ["number","null"] },
          stroke: { type: "string" },
          zone: { type: "string" },
          rep_pattern: { type: "array", items: { type: "object", additionalProperties: false, required: ["rep","zone","instruction"], properties: { rep: { type: "integer" }, zone: { type: "string" }, instruction: { type: "string" } } } },
          equipment: { type: "array", items: { type: "string" } },
          start_type: { type: "string" },
          pace_distance: { type: ["integer","null"] },
          instruction: { type: "string" },
          uncertain: { type: "boolean" }
        }
      } }
    }
  }
};
const SESSION_DATA_SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["title","session_date","day_part","squads","planned_distance","primary_system","technical_focus","summary","interpretation_language","warnings"],
  properties: {
    title:{type:"string"},session_date:{type:"string"},day_part:{type:"string"},squads:{type:"array",items:{type:"string"}},
    planned_distance:{type:["integer","null"]},primary_system:{type:"string"},technical_focus:{type:"string"},summary:{type:"string"},
    interpretation_language:{type:"string"},warnings:{type:"array",items:{type:"string"}}
  }
};
const VOICE_DATA_SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["summary","category","session_changes","athlete_response","coaching_cues","follow_ups","detected_times","finish_session"],
  properties: {
    summary:{type:"string"},category:{type:"string"},session_changes:{type:"array",items:{type:"string"}},athlete_response:{type:"array",items:{type:"string"}},coaching_cues:{type:"array",items:{type:"string"}},follow_ups:{type:"array",items:{type:"string"}},
    detected_times:{type:"array",items:{type:"object",additionalProperties:false,required:["athlete_name","distance","stroke","set_label","send_off","times_seconds"],properties:{athlete_name:{type:"string"},distance:{type:["integer","null"]},stroke:{type:"string"},set_label:{type:"string"},send_off:{type:"string"},times_seconds:{type:"array",items:{type:"number"}}}}},
    finish_session:{type:"object",additionalProperties:false,required:["what_changed","went_well","reinforce","athlete_notes","carry_forward","athlete_response","modifications","race_split_evidence"],properties:{what_changed:{type:"string"},went_well:{type:"string"},reinforce:{type:"string"},athlete_notes:{type:"string"},carry_forward:{type:"string"},athlete_response:{type:"string"},modifications:{type:"string"},race_split_evidence:{type:"string"}}}
  }
};
const SESSION_RESPONSE_SCHEMA = {type:"object",additionalProperties:false,required:["raw_text","structured_blocks","structured_data"],properties:{raw_text:{type:"string"},structured_blocks:BLOCK_SCHEMA,structured_data:SESSION_DATA_SCHEMA}};
const NOTE_RESPONSE_SCHEMA = {type:"object",additionalProperties:false,required:["raw_text","structured_blocks","structured_data"],properties:{raw_text:{type:"string"},structured_blocks:BLOCK_SCHEMA,structured_data:VOICE_DATA_SCHEMA}};
const BULLETS_SCHEMA = {type:"object",additionalProperties:false,required:["notes","swimmer_notes","swimmers"],properties:{notes:{type:"array",items:{type:"string"}},swimmer_notes:{type:"array",items:{type:"string"}},swimmers:{type:"array",items:{type:"object",additionalProperties:false,required:["name","times_seconds"],properties:{name:{type:"string"},times_seconds:{type:"array",items:{type:"number"}}}}}}};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" },
  });
}

function envJsonKey(name: string, preferred = "default") {
  try {
    const parsed = JSON.parse(Deno.env.get(name) || "{}");
    return parsed[preferred] || Object.values(parsed)[0] || "";
  } catch {
    return "";
  }
}

function supabaseKeys() {
  const url = Deno.env.get("SUPABASE_URL") || "";
  const anon = Deno.env.get("SUPABASE_ANON_KEY") || envJsonKey("SUPABASE_PUBLISHABLE_KEYS");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || envJsonKey("SUPABASE_SECRET_KEYS");
  return { url, anon: String(anon || ""), service: String(service || "") };
}

async function authenticatedClients(req: Request) {
  const { url, anon, service } = supabaseKeys();
  if (!url || !anon || !service) throw new Error("Supabase function environment is incomplete.");
  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) throw new Error("Sign in before using transcription.");
  const token = authorization.slice(7);
  const authClient = createClient(url, anon, { auth: { persistSession: false } });
  const { data: userData, error: userError } = await authClient.auth.getUser(token);
  if (userError || !userData.user) throw new Error("Your login has expired. Sign in again and retry.");
  const userClient = createClient(url, anon, {
    auth: { persistSession: false },
    global: { headers: { Authorization: authorization } },
  });
  const admin = createClient(url, service, { auth: { persistSession: false } });
  return { user: userData.user, userClient, admin };
}

function stripJsonFence(value: string) {
  return value.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
}

function parseJsonText(value: string) {
  const clean = stripJsonFence(value);
  try { return JSON.parse(clean); } catch {}
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");
  if (start >= 0 && end > start) return JSON.parse(clean.slice(start, end + 1));
  throw new Error("The AI response was not valid structured JSON.");
}

function responseOutputText(data: any) {
  if (typeof data?.output_text === "string") return data.output_text;
  const out: string[] = [];
  for (const item of data?.output || []) {
    for (const part of item?.content || []) {
      if (part?.type === "output_text" && typeof part.text === "string") out.push(part.text);
    }
  }
  return out.join("\n");
}

async function openAIResponses(input: any, model = TEXT_MODEL) {
  if (!OPENAI_KEY) throw new Error("OPENAI_API_KEY is not configured in Supabase Edge Function secrets.");
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { "Authorization": `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, input, temperature: 0 }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || `OpenAI response failed (${response.status}).`);
  const text = responseOutputText(data);
  if (!text) throw new Error("OpenAI returned no usable text.");
  return { text, requestId: data.id || "", model: data.model || model };
}

async function openAiJson(input: any, model: string, name: string, schema: any) {
  if (!OPENAI_KEY) throw new Error("OPENAI_API_KEY is not configured in Supabase Edge Function secrets.");
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { "Authorization": `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, input, text: { format: { type: "json_schema", name, strict: true, schema } } }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || `OpenAI response failed (${response.status}).`);
  const text = responseOutputText(data);
  if (!text) throw new Error("OpenAI returned no usable structured text.");
  return { payload: JSON.parse(text), requestId: data.id || "", model: data.model || model };
}

const TRANSCRIPTION_CUE_FINGERPRINTS = [
  "swimming coaching dictation",
  "preserve numbers repetitions distances send offs and abbreviations accurately",
  "preserve numbers repetitions distances send-offs and abbreviations accurately",
  "vocabulary mclay swimming",
];

function normaliseTranscript(value: string) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function transcriptIsInstructionLeak(value: string) {
  const text = normaliseTranscript(value);
  if (!text) return false;
  return TRANSCRIPTION_CUE_FINGERPRINTS.some((phrase) => text.includes(normaliseTranscript(phrase)));
}

// 7 Dec 2026: name the upload after what it really is. iPhone Safari records audio/mp4 (AAC); Android Chrome
// records audio/webm. OpenAI decides the format from the extension, so an mp4 called ".webm" is refused.
function audioFilename(blob: Blob, given: string) {
  const type = String(blob?.type || "").toLowerCase();
  const ext = /mp4|m4a|aac/.test(type) ? "m4a" : /mpeg|mp3/.test(type) ? "mp3" : /ogg/.test(type) ? "ogg"
    : /wav/.test(type) ? "wav" : /webm/.test(type) ? "webm" : "";
  const base = String(given || "recording").replace(/\.[a-z0-9]+$/i, "") || "recording";
  if (ext) return `${base}.${ext}`;
  return given || "recording.webm";
}

async function transcribeAudio(blob: Blob, filename: string) {
  if (!OPENAI_KEY) throw new Error("OPENAI_API_KEY is not configured in Supabase Edge Function secrets.");
  if (!blob || blob.size < 800) throw new Error("The recording is empty or too short to transcribe. The saved media was kept for retry.");
  const name = audioFilename(blob, filename);
  const attempt = async (model: string) => {
    const form = new FormData();
    form.append("file", blob, name);
    form.append("model", model);
    form.append("response_format", "json");
    const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {method:"POST",headers:{"Authorization":`Bearer ${OPENAI_KEY}`},body:form});
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.error?.message || `OpenAI audio transcription failed (${response.status}).`);
    return { text: String(data.text || "").trim(), requestId: data.id || "", model };
  };
  let result = await attempt(TRANSCRIBE_MODEL);
  if (!result.text && TRANSCRIBE_FALLBACK_MODEL && TRANSCRIBE_FALLBACK_MODEL !== TRANSCRIBE_MODEL) result = await attempt(TRANSCRIBE_FALLBACK_MODEL);
  if (!result.text) throw new Error("The saved recording did not produce a transcript. Retry is available without recording again.");
  if (transcriptIsInstructionLeak(result.text)) throw new Error("Transcription instructions were returned instead of the coach's speech. The saved media was kept and nothing was applied.");
  return result;
}

// 8 Dec 2026 (Andy: "stroke rate William, one, two, three on his hand hits ... time those three strokes to give me a
// strokes per minute number"). The words are not what matters, their timing is: the audio is read again with a
// timestamp on every word, and the rate is worked out from when the coach said the first and last count. Each count
// marks one hand hit of the same hand, i.e. one stroke cycle, so 3 counts = 2 cycles. Kept only when it is a believable
// swimming rate (15-90 cycles a minute); otherwise nothing is reported rather than a wrong number.
const COUNT_WORDS: Record<string, number> = { one: 1, won: 1, "1": 1, two: 2, to: 2, too: 2, "2": 2, three: 3, tree: 3, "3": 3, four: 4, for: 4, "4": 4, five: 5, "5": 5, six: 6, "6": 6 };
async function strokeRates(blob: Blob, filename: string) {
  if (!OPENAI_KEY) return [];
  const form = new FormData();
  form.append("file", blob, audioFilename(blob, filename));
  form.append("model", "whisper-1");
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "word");
  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { "Authorization": `Bearer ${OPENAI_KEY}` }, body: form });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !Array.isArray(data?.words)) return [];
  const words = data.words.map((w: any) => ({ w: String(w.word || "").toLowerCase().replace(/[^a-z0-9]/g, ""), start: Number(w.start) })).filter((w: any) => w.w && Number.isFinite(w.start));
  return strokeRatesFromWords(words);
}
function strokeRatesFromWords(words: { w: string; start: number }[]) {
  const out: { name: string; rate: number; counts: number; seconds: number }[] = [];
  for (let i = 0; i < words.length - 1; i++) {
    if (!(words[i].w === "stroke" && /^rates?$/.test(words[i + 1].w))) continue;
    let j = i + 2; const name: string[] = [];
    while (j < words.length && COUNT_WORDS[words[j].w] !== 1 && name.length < 3) { name.push(words[j].w); j++; }
    const hits: number[] = []; let want = 1;
    while (j < words.length && COUNT_WORDS[words[j].w] === want) { hits.push(words[j].start); want++; j++; }
    if (hits.length >= 3) {
      const span = hits[hits.length - 1] - hits[0], rate = span > 0 ? (hits.length - 1) * 60 / span : 0;
      if (rate >= 15 && rate <= 90) out.push({ name: name.join(" "), rate: Math.round(rate * 10) / 10, counts: hits.length, seconds: Math.round(span * 100) / 100 });
    }
    i = Math.max(i, j - 1);
  }
  return out;
}

// 7 Dec 2026: a poolside voice note becomes a few short bullet points, not the whole talk-through.
async function voiceNoteBullets(rawText: string, typed = false) {
  // 7 Dec 2026 (Andy: "briefer notes like it does at the meet"): same shape as the meet race notes -- what was
  // seen, then what to work on, each a few words.
  const instruction = `${typed ? "A swimming coach typed this note quickly on pool deck; it may have typos, shorthand and missing punctuation -- read it for meaning and fix the spelling." : "A swimming coach recorded this voice note on pool deck while watching a set."} Write it the way a coach jots notes on a clipboard, as brief as the coach's post-race notes.
- First, up to 3 points of what the coach saw (stroke, kick, breathing, body line, turns, pace, effort), each 3 to 8 words. Combine repeats into one point. Use the coach's meaning, shortened.
- Then, ONLY if the coach said or plainly implied it, up to 2 points starting "Work on: ", each 3 to 8 words.
- Lead a point with the swimmer's first name when the coach named one.
- Keep names, times, splits, stroke rates, distances and numbers exactly as spoken. Never invent or correct a name, time or number. Drop filler and thinking aloud.
- No headings, no bullet symbols, no full stops at the end.
- notes are for coaches only: keep the coach's frank meaning (a "shit turn" can stay "Poor turn, no push off wall"), just shortened.
swimmer_notes: the SAME points in the SAME order (same count as notes), rewritten for the swimmer (aged 10-18) and parents. This clean version is also what coaches see day to day.
- Warm, plain NZ English, positive: each fault becomes what to do ("No push off the wall" -> "Push hard off every wall"); strengths stay strengths.
- Talk to the swimmer as "you" when the note is about one swimmer; otherwise use first names. Keep every name, time and number exactly.
- Never swear; never use "bad", "poor", "wrong", "shit", "terrible" or "failed". Never add a point. Keep a "Work on: " point starting "Work on: ".
swimmers: every swimmer the coach named, as said (first name is fine), with the swim TIMES the coach called for them in seconds, in order ("William 1:05, 1:04" -> times_seconds [65, 64]; "32.5" -> 32.5). Only clock times of swims -- never stroke counts, stroke-rate counting ("one, two, three"), distances, reps or send-offs. A named swimmer with no time gets times_seconds []. Never invent a name or a time.
${COACH_LINGO}`;
  const input = [
    { role: "developer", content: [{ type: "input_text", text: "You write short, faithful pool-deck coaching notes for McLay Swimming OS, plus a positive version of the same notes for the swimmer. Never add anything the coach did not say." }] },
    { role: "user", content: [{ type: "input_text", text: `${instruction}\n\n${typed ? "TYPED NOTE" : "VOICE NOTE TRANSCRIPT"}:\n${rawText}` }] },
  ];
  let result;
  try { result = await openAiJson(input, TEXT_MODEL, "mclay_voice_note_bullets", BULLETS_SCHEMA); }
  catch (error) {
    if (!TEXT_FALLBACK_MODEL || TEXT_FALLBACK_MODEL === TEXT_MODEL) throw error;
    result = await openAiJson(input, TEXT_FALLBACK_MODEL, "mclay_voice_note_bullets", BULLETS_SCHEMA);
  }
  const tidy = (list: unknown) => (Array.isArray(list) ? list : []).map((n: unknown) => String(n || "").replace(/^[\s•\-*]+/, "").trim()).filter(Boolean).slice(0, 6);
  const notes = tidy(result.payload?.notes);
  let swimmer = tidy(result.payload?.swimmer_notes);
  // The swimmer version is used only when it is the same points: same count, same numbers, no harsh words.
  const nums = (list: string[]) => (list.join(" ").match(/\d+(?:[.:]\d+)*/g) || []).sort().join(",");
  if (swimmer.length !== notes.length || nums(swimmer) !== nums(notes) || /\b(shit|crap|bad|poor|wrong|terrible|failed|useless|lazy)\b/i.test(swimmer.join(" "))) swimmer = [];
  const swimmers = (Array.isArray(result.payload?.swimmers) ? result.payload.swimmers : []).map((s: any) => ({ name: String(s?.name || "").trim(), times_seconds: (Array.isArray(s?.times_seconds) ? s.times_seconds : []).map(Number).filter((t: number) => t > 5 && t < 3600) })).filter((s: any) => s.name).slice(0, 20);
  return { notes, swimmer_notes: swimmer, swimmers, requestId: result.requestId, model: result.model };
}

function bytesToBase64(bytes: Uint8Array) {
  const chunks: string[] = [];
  const size = 0x8000;
  for (let i = 0; i < bytes.length; i += size) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, Math.min(i + size, bytes.length))));
  }
  return btoa(chunks.join(""));
}

async function transcribePhoto(blob: Blob, mimeType: string) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const imageUrl = `data:${mimeType || "image/jpeg"};base64,${bytesToBase64(bytes)}`;
  const instruction = `Read this swimming session board or handwritten programme. First preserve a faithful raw_text transcription of what is actually visible, including numbers, repetition marks, distances, strokes, equipment, send-offs, rests, headings, handwritten changes and the visible order. Never invent unreadable values; use [unclear] and mark the affected structured item uncertain=true.
Then interpret that faithful source into the same canonical swimming-session structure used for voice and typed input. Preserve parent repeats and scope, separate work from cues, use counts_distance=false for within-length/components that are already inside parent work, and never count rest/round/HR numbers as metres. If repetitions have different physiological zones (for example 3 x 200 with #1 Regeneration, #2 Development, #3 Overload), keep ONE parent work item and fill rep_pattern for each numbered repetition; use rep_pattern=[] when no numbered per-rep pattern exists; never detach or duplicate the pattern as loose notes. For constructions such as 6 x 150 with 2 rounds within each 150 followed by 25m component instructions, the 6 x 150 is the only counted work and every internal component is a cue with counts_distance=false. Conditional test work such as a timed 400 IM only for swimmers who still need it belongs in a Test block and does not add to whole-group planned distance. If the board contains an unmistakable correction, structured_blocks should reflect the final intended instruction while raw_text still shows the source. Leave structured_data.title blank unless an explicit title is visible. Vocabulary: ${SWIM_VOCABULARY}
${COACH_LINGO}`;
  return await openAiJson([
    { role: "developer", content: [{ type: "input_text", text: "You are the session-intent interpreter for McLay Swimming OS. Read the board faithfully, then structure it without changing coaching intent." }] },
    { role: "user", content: [{ type: "input_text", text: instruction }, { type: "input_image", image_url: imageUrl, detail: "high" }] },
  ], VISION_MODEL, "mclay_session_photo", SESSION_RESPONSE_SCHEMA);
}

function notePurposeInstruction(purpose: string) {
  const field = purpose.startsWith("finish_question:") ? purpose.slice("finish_question:".length) : "";
  const targets: Record<string, string> = {
    reviewWhatChanged: "Put the complete answer in finish_session.what_changed.",
    reviewWentWell: "Put the complete answer in finish_session.went_well.",
    reviewReinforce: "Put the complete answer in finish_session.reinforce.",
    reviewAthletes: "Put the complete answer in finish_session.athlete_notes.",
    reviewCarry: "Put the complete answer in finish_session.carry_forward.",
  };
  if (targets[field]) return `${targets[field]} Leave unrelated finish_session fields empty.`;
  if (purpose === "session_debrief") return "Map only what was said into what_changed, went_well, reinforce, athlete_notes, carry_forward, athlete_response, modifications and race_split_evidence. Leave unstated fields empty.";
  if (purpose === "athlete_note") return "Treat this as a swimmer-specific coaching note. Preserve the swimmer's stated response, cues and follow-ups without adding interpretation.";
  return "Extract only stated coaching notes, session changes, swimmer response, follow-ups and unambiguous spoken times. Never invent a swimmer, time or set.";
}

async function structureText(rawText: string, purpose: string, sourceType: string) {
  if (transcriptIsInstructionLeak(rawText)) throw new Error("Transcription instructions were returned instead of the coach's speech. Nothing was applied.");
  const isSession = ["planned", "actual", "planned_session", "session_plan", "session"].includes(purpose) || sourceType === "photo";
  const instructions = isSession
    ? `Interpret the coach's swimming programme by meaning, not by formatting or the order in which it was spoken.
The source may be rough dictation, shorthand, self-corrections, a continuous paragraph, or a language other than English. Understand the source language, but emit canonical block types and swimming fields in English while keeping raw_text verbatim.
Build the intended final session order: warm-up, pre-set/skill, main set, post-set/support, warm-down, even if the coach described blocks out of order.
Preserve every explicit repetition, distance, send-off, rest, stroke, equipment instruction, zone/intensity, start type, race/event pace, technical cue and parent repeat.
Scope phrases such as "repeat that three times", "two rounds", "all on 45", "10 seconds rest", and "then 200 easy" to the smallest clearly intended parent/set.
A parent set broken into child/component lines is structure, not extra distance. Set counts_distance=false on child composition/cue rows whose metres are already included by the parent. Within-length cues such as 15m max inside 4x25 have counts_distance=false and do not add metres.
Rest durations, HR numbers, round numbers and cue numbers are never metres.
If the coach unmistakably corrects themself, use the latest explicit correction in structured_blocks while preserving the full original wording in raw_text. A session may be spoken out of chronological order; reconstruct Warm-up, Pre-set, Main set, Post-set, Test and Warm-down by meaning rather than by the order in which the coach happened to mention them. Never append a set distance or stray transcription fragment to structured_data.title.
Do not invent missing distances, reps, rest, stroke, warm-ups, warm-downs or titles. Do not turn a cue into runnable work. Mark an item uncertain=true and add a short warning rather than making a confident guess.
Do not use the full transcript as the title. Leave structured_data.title blank unless the coach explicitly gives a session title.
Do not rely on structured_data.planned_distance as truth; the app validator will calculate metres from the structured blocks.
${COACH_LINGO}`
    : notePurposeInstruction(purpose);
  const input = [
    { role: "developer", content: [{ type: "input_text", text: "You are the session-intent interpreter for McLay Swimming OS. Preserve coaching intent exactly, structure it precisely, and never silently repair uncertainty by invention." }] },
    { role: "user", content: [{ type: "input_text", text: `${instructions} Vocabulary for interpretation only: ${SWIM_VOCABULARY}\n\nVERBATIM SOURCE TEXT — use only this as content:\n${rawText}` }] },
  ];
  let result;
  try {
    result = await openAiJson(input, TEXT_MODEL, isSession ? "mclay_session_voice" : "mclay_coach_note", isSession ? SESSION_RESPONSE_SCHEMA : NOTE_RESPONSE_SCHEMA);
  } catch (error) {
    if (!TEXT_FALLBACK_MODEL || TEXT_FALLBACK_MODEL === TEXT_MODEL) throw error;
    console.warn(`Structure model ${TEXT_MODEL} failed; retrying ${TEXT_FALLBACK_MODEL}`, error);
    result = await openAiJson(input, TEXT_FALLBACK_MODEL, isSession ? "mclay_session_voice" : "mclay_coach_note", isSession ? SESSION_RESPONSE_SCHEMA : NOTE_RESPONSE_SCHEMA);
  }
  result.payload.raw_text = rawText.trim();
  return result;
}

async function updateTranscription(userClient: any, id: string, patch: Record<string, unknown>) {
  if (!id) return;
  await userClient.from("session_transcriptions").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
}

async function healthCheck(admin: any) {
  const tableCheck = await admin.from("session_transcriptions").select("id", { count: "exact", head: true }).limit(1);
  const bucketCheck = await admin.storage.getBucket(BUCKET);
  let openai = { configured: Boolean(OPENAI_KEY), connected: false, model: TRANSCRIBE_MODEL, error: "" };
  if (OPENAI_KEY) {
    try {
      const check = await fetch(`https://api.openai.com/v1/models/${encodeURIComponent(TRANSCRIBE_MODEL)}`, {
        headers: { "Authorization": `Bearer ${OPENAI_KEY}` },
      });
      const data = await check.json().catch(() => ({}));
      openai.connected = check.ok;
      if (!check.ok) openai.error = data?.error?.message || `OpenAI returned ${check.status}`;
    } catch (error) {
      openai.error = error instanceof Error ? error.message : String(error);
    }
  }
  return {
    ok: !tableCheck.error && !bucketCheck.error && openai.configured && openai.connected,
    function_deployed: true,
    transcription_table: { ok: !tableCheck.error, error: tableCheck.error?.message || "" },
    media_bucket: { ok: !bucketCheck.error, name: BUCKET, private: bucketCheck.data ? !bucketCheck.data.public : null, error: bucketCheck.error?.message || "" },
    openai,
    checked_at: new Date().toISOString(),
  };
}

async function coachAI(task: string, payload: any) {
  let instruction = "";
  let shape = "{}";
  if (task === "parse_adaptation_rule") {
    instruction = "Convert the coach's adaptation instruction into a compact rule. Preserve all exact numbers and do not add restrictions.";
    shape = '{"rule_json":{"volume_ratio":null,"distance":null,"cycle_seconds":null,"min_cycle_seconds":null,"max_cycle_seconds":null,"cycle_multiplier":null,"quality_only":false,"block_type":"","remove_block_type":"","equipment":"","keep_skill":false,"keep_quality":false},"summary":"","warnings":[]}';
  } else if (task === "generate_adaptation") {
    instruction = "Create one swimmer-specific version of the supplied canonical session. Preserve the physiological purpose, technical cues and total working window. Apply only supplied approved rules and evidence. Do not invent medical advice.";
    shape = '{"adapted_session_text":"","summary":"","warnings":[]}';
  } else if (task === "generate_weekly_report") {
    instruction = "Draft a factual weekly coaching report only from the supplied evidence. Distinguish planned from recorded actual work. Do not invent outcomes.";
    shape = '{"report_text":"","summary":"","warnings":[]}';
  } else {
    throw new Error(`Unsupported coach_ai task: ${task}`);
  }
  const result = await openAIResponses([
    { role: "developer", content: [{ type: "input_text", text: "You assist the head coach inside McLay Swimming OS. Output valid JSON only." }] },
    { role: "user", content: [{ type: "input_text", text: `${instruction}\nReturn JSON only in this shape:\n${shape}\n\nPAYLOAD:\n${JSON.stringify(payload)}` }] },
  ]);
  return parseJsonText(result.text);
}

Deno.serve(async (req: Request) => {
  let activeTranscriptionId = "";
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return jsonResponse({ error: "POST required" }, 405);

  let clients: Awaited<ReturnType<typeof authenticatedClients>> | null = null;
  try {
    clients = await authenticatedClients(req);
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const action = String(form.get("action") || "transcribe_direct");
      if (action !== "transcribe_direct") throw new Error("Unsupported multipart action.");
      const sourceType = String(form.get("source_type") || "voice");
      const purpose = String(form.get("purpose") || "planned_session");
      if (sourceType === "video") throw new Error("Video containers are preserved by the app, but their audio must be extracted to WAV before transcription. Update the web app to v3.10.6 and retry the extracted audio.");
      const file = form.get("file");
      if (!(file instanceof File)) throw new Error("No recording or image was supplied.");
      if (purpose === "coach_voice_note" && sourceType !== "photo") {
        const audio = await transcribeAudio(file, file.name);
        let notes: string[] = [];
        let swimmerNotes: string[] = [];
        let swimmers: any[] = [];
        let rates: any[] = [];
        let model = audio.model;
        const [bullets, sr] = await Promise.allSettled([voiceNoteBullets(audio.text), /stroke\s*rate/i.test(audio.text) ? strokeRates(file, file.name) : Promise.resolve([])]);
        if (bullets.status === "fulfilled") { notes = bullets.value.notes; swimmerNotes = bullets.value.swimmer_notes; swimmers = bullets.value.swimmers; model = `${audio.model} + ${bullets.value.model}`; }
        else console.warn("Bullet notes failed; returning transcript only", bullets.reason);
        if (sr.status === "fulfilled") rates = sr.value; else console.warn("Stroke rate timing failed", sr.reason);
        return jsonResponse({ raw_text: audio.text, notes, swimmer_notes: swimmerNotes, swimmers, stroke_rates: rates, structured_blocks: [], structured_data: {}, provider: "openai", model, request_id: audio.requestId });
      }
      let rawText = "";
      let result: { payload: any; requestId: string; model: string };
      if (sourceType === "photo") {
        result = await transcribePhoto(file, file.type);
        rawText = String(result.payload.raw_text || "").trim();
      } else {
        const audio = await transcribeAudio(file, file.name);
        rawText = audio.text;
        result = await structureText(rawText, purpose, sourceType);
      }
      return jsonResponse({
        raw_text: rawText || result.payload.raw_text || "",
        structured_blocks: result.payload.structured_blocks || [],
        structured_data: result.payload.structured_data || {},
        provider: "openai",
        model: result.model,
        request_id: result.requestId,
      });
    }

    const body = await req.json().catch(() => ({}));
    if (body.action === "health") return jsonResponse(await healthCheck(clients.admin));
    if (body.action === "coach_ai") return jsonResponse(await coachAI(String(body.task || ""), body.payload || {}));
    // 7 Dec 2026 (Andy: typed notes "can be rough and have misspelling"): a typed note gets the same clean, positive
    // short version as a voice note.
    if (body.action === "clean_note") {
      const text = String(body.text || "").trim();
      if (!text) throw new Error("Note text is required.");
      const b = await voiceNoteBullets(text.slice(0, 4000), true);
      return jsonResponse({ notes: b.notes, swimmer_notes: b.swimmer_notes, model: b.model, request_id: b.requestId });
    }
    if (body.action === "structure_session_text") {
      const rawText = String(body.raw_text || "").trim();
      if (!rawText) throw new Error("Session text is required.");
      const result = await structureText(rawText, "planned_session", "text");
      return jsonResponse({
        raw_text: rawText,
        structured_blocks: result.payload.structured_blocks || [],
        structured_data: result.payload.structured_data || {},
        provider: "openai",
        model: result.model,
        request_id: result.requestId,
      });
    }

    const transcriptionId = String(body.transcription_id || "");
    activeTranscriptionId = transcriptionId;
    const captureId = String(body.capture_id || "");
    const sessionId = String(body.session_id || "");
    const sourceType = String(body.source_type || "voice");
    const purpose = String(body.purpose || (sourceType === "photo" ? "planned" : "quick_note"));
    const mediaPath = String(body.media_path || "");
    if (sourceType === "video") throw new Error("Video containers are not sent directly to audio transcription. The v3.10.6 app must extract and send the commentary audio while preserving the video.");
    const rawOverride = String(body.raw_text_override || "").trim();
    if (!transcriptionId || !sessionId) throw new Error("Transcription and session IDs are required.");

    const { data: session, error: sessionError } = await clients.userClient.from("sessions").select("id,organisation_id").eq("id", sessionId).maybeSingle();
    if (sessionError || !session) throw new Error("You do not have access to this session.");
    await updateTranscription(clients.userClient, transcriptionId, { status: "transcribing", error_message: "" });

    let rawText = rawOverride;
    let requestId = "";
    let model = "";
    let finalPayload: any;

    if (rawOverride) {
      const structured = await structureText(rawOverride, purpose, sourceType);
      finalPayload = structured.payload;
      requestId = structured.requestId;
      model = structured.model;
    } else {
      if (!captureId || !mediaPath) throw new Error("The recording or photo has not finished uploading yet. Wait a moment, then retry this item.");
      const { data: capture, error: captureError } = await clients.userClient.from("captures").select("id,session_id,mime_type").eq("id", captureId).eq("session_id", sessionId).maybeSingle();
      if (captureError || !capture) throw new Error("The linked media capture is unavailable.");
      const { data: media, error: mediaError } = await clients.userClient.storage.from(BUCKET).download(mediaPath);
      if (mediaError || !media) throw new Error(mediaError?.message || "The media file could not be downloaded.");
      if (sourceType === "photo") {
        const photo = await transcribePhoto(media, capture.mime_type || media.type || "image/jpeg");
        finalPayload = photo.payload;
        rawText = String(photo.payload.raw_text || "").trim();
        requestId = photo.requestId;
        model = photo.model;
      } else {
        const typed = media.type ? media : new Blob([media], { type: capture.mime_type || "" });
        const audio = await transcribeAudio(typed, mediaPath.split("/").pop() || "recording.webm");
        rawText = audio.text;
        const structured = await structureText(rawText, purpose, sourceType);
        finalPayload = structured.payload;
        requestId = structured.requestId || audio.requestId;
        model = `${audio.model} + ${structured.model}`;
      }
    }

    const patch = {
      status: "review",
      raw_text: rawText || finalPayload.raw_text || "",
      structured_blocks: finalPayload.structured_blocks || [],
      structured_data: finalPayload.structured_data || {},
      error_message: "",
      provider: "openai",
      provider_model: model,
      provider_request_id: requestId,
      completed_at: new Date().toISOString(),
    };
    await updateTranscription(clients.userClient, transcriptionId, patch);
    return jsonResponse({ ...patch, model, request_id: requestId });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    try {
      if (clients && activeTranscriptionId) {
        await updateTranscription(clients.userClient, activeTranscriptionId, { status: "error", error_message: message });
      }
    } catch {}
    return jsonResponse({ error: message }, /sign in|expired|access/i.test(message) ? 401 : 400);
  }
});
