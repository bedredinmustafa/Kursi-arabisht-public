/**
 * Kursi Arabisht — Edge Function: sync-fjalori
 * ---------------------------------------------------------------------------
 * Sinkronizon automatikisht (çdo 6 orë):
 *   1. Fjalorin nga Google Sheets (tabi "Fjalori") në tabelën public.words
 *   2. Ilustrimet PNG nga dosjet Google Drive -> Supabase Storage ("illustrations")
 *   3. Audion arabisht -> Supabase Storage ("audio"):
 *      - Përparësi kanë incizimet e mësuesit në Drive (p.sh. 237.mp3)
 *      - Për fjalët e reja ose të ndryshuara, gjeneron audio studio WAV me
 *        Gemini 3.8 TTS (zëri ar-001-tutor-2, shqiptim klasik/saudit me ج /dʒ/)
 *        me rregullat e sakta pausale dhe pauza natyrale për shumësat/frazat.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const DEFAULT_SHEET_ID = "";
const DEFAULT_SHEET_TAB = "Fjalori";
const DEFAULT_DRIVE_FOLDER_IDS: string[] = [];
const MAX_IMAGES_PER_RUN = 30;
const MAX_AUDIO_PER_RUN = 12;
const MAX_RUN_BUDGET_MS = 42_000;

const AUDIO_HASH_PREFIX = "gemini:v2:";
const DEFAULT_GEMINI_TTS_MODELS = [
  "gemini-3.8-flash-lite-tts",
  "gemini-3.8-flash-tts",
];
const DEFAULT_GEMINI_TTS_VOICE = "ar-001-tutor-2";

const SHORT_VOWELS = new Set(["\u064E", "\u064F", "\u0650"]);
const SUKUN = "\u0652";
const TA_MARBUTA = "\u0629";
const BARE_CONSONANTS_FOR_SUKUN = new Set(Array.from("ءأؤئبتثجحخدذرزسشصضطظعغفقكلمن"));
const TRAILING_PUNCT_RE = /([\s؟?!.…"'»«)\]]*)$/;

const GEMINI_STYLE_PROMPT =
  "Warm, clear, unhurried Saudi Arabian Modern Standard Arabic (Fusha) teacher from Riyadh. " +
  "Pronounce the letter ج (Jim) firmly as a crisp affricate /dʒ/ (like 'j' in 'jam', classical Hijazi/Najdi pronunciation), " +
  "never as soft 'zh' (/ʒ/). " +
  "Use natural pausal form on bare nouns without adding unwritten tanween (-un / -tun); " +
  "pronounce feminine endings هْ / ة softly as -ah (e.g., talibah, sabburah, wahdah). " +
  "Whenever a verb, pronoun, or phrase has an explicit written final short vowel (َ ُ ِ), " +
  "pronounce that final -a, -u, or -i clearly (e.g., ayna taskunu, kataba, yaktubu, anta, anti, kayfa haluka). " +
  "Keep a clean, natural silent pause wherever <short pause> appears.";

interface ParsedWord {
  id: number;
  ligjerata: string;
  njesia: string;
  arabisht: string;
  leximi: string;
  shqip: string;
  kategoria: string;
}

interface DriveFile {
  id: string;
  name: string;
  md5Checksum?: string;
  modifiedTime?: string;
  mimeType?: string;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(cell);
        cell = "";
      } else if (ch === "\r" && next === "\n") {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
        i++;
      } else if (ch === "\n" || ch === "\r") {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
      } else {
        cell += ch;
      }
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function parseFjaloriCsv(csvText: string): ParsedWord[] {
  if (!csvText || csvText.trim().startsWith("<!DOCTYPE") || csvText.trim().startsWith("<html")) {
    throw new Error("Përgjigjja nga Google Sheets nuk është CSV e vlefshme.");
  }

  const rows = parseCsv(csvText);
  if (rows.length < 2) {
    throw new Error("Tabela Fjalori nuk përmban rreshta fjalësh.");
  }

  const headerMap = new Map<string, number>();
  rows[0].forEach((h, idx) => headerMap.set(normalizeHeader(h), idx));

  const required = ["id", "ligjerata", "njesia", "arabisht", "leximi", "shqip", "kategoria"];
  for (const col of required) {
    if (!headerMap.has(col)) {
      throw new Error(`Mungon kolona e detyrueshme në tabelë: ${col}`);
    }
  }

  const seenIds = new Set<number>();
  const words: ParsedWord[] = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const get = (key: string) => (r[headerMap.get(key)!] ?? "").trim();

    const rawId = get("id");
    if (!rawId) continue;

    const idNum = Number(rawId);
    if (!Number.isInteger(idNum) || idNum <= 0) {
      throw new Error(`ID e pavlefshme në rreshtin ${i + 1}: ${rawId}`);
    }
    if (seenIds.has(idNum)) {
      throw new Error(`ID e dyfishtë në tabelë: ${idNum}`);
    }

    const arabisht = get("arabisht");
    const shqip = get("shqip");
    if (!arabisht || !shqip) continue;

    seenIds.add(idNum);
    words.push({
      id: idNum,
      ligjerata: get("ligjerata"),
      njesia: get("njesia"),
      arabisht,
      leximi: get("leximi"),
      shqip,
      kategoria: get("kategoria"),
    });
  }

  if (words.length === 0) {
    throw new Error("Nuk u gjet asnjë fjalë e vlefshme në tabin Fjalori.");
  }

  return words;
}

function parseMediaFilename(
  filename: string,
  ext: "png" | "mp3"
): { wordId: number; storageName: string } | null {
  const re = ext === "png" ? /^0*(\d+)\.png$/i : /^0*(\d+)\.mp3$/i;
  const match = filename.trim().match(re);
  if (!match) return null;
  const wordId = Number(match[1]);
  if (!Number.isInteger(wordId) || wordId <= 0) return null;
  const storageName = `${String(wordId).padStart(3, "0")}.${ext}`;
  return { wordId, storageName };
}

function isPngBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length > 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  );
}

function splitArabicSegments(rawArabic: string): string[] {
  let clean = rawArabic
    .replace(/\.{2,}|…/g, " ")
    .replace(/ـ/g, "")
    .trim();

  let notePart = "";
  const parenMatch = clean.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (parenMatch && parenMatch[1].trim()) {
    clean = parenMatch[1].trim();
    notePart = parenMatch[2]
      .replace(/^\s*(?:ج|مثنى|الجمع)\s*[:：]\s*/u, "")
      .trim();
  }

  const primarySegments = clean
    .split(/\s*(?:\/|—)\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  const noteSegments = notePart
    ? notePart.split(/\s*\/\s*/).map((s) => s.trim()).filter(Boolean)
    : [];

  return [...primarySegments, ...noteSegments];
}

function prepareGeminiSegment(seg: string): string {
  const match = seg.match(TRAILING_PUNCT_RE);
  const trailing = match ? match[1] : "";
  const punct = trailing.trim();
  let core = (trailing ? seg.slice(0, seg.length - trailing.length) : seg).trim();
  if (!core) return seg;

  // Hiq presjen e brendshme arabe "،" që të mos krijojë pauzë të tepërt brenda një fjalie
  core = core.replace(/،/g, " ").replace(/\s+/g, " ").trim();
  if (!core) return seg;

  const lastChar = core[core.length - 1];
  if (lastChar === TA_MARBUTA) {
    // Konverto ة fundore pa zanore në هْ për shqiptim të pastër "-ah" (jo "-tun")
    core = core.slice(0, -1) + "ه" + SUKUN;
  } else if (core.length >= 2 && lastChar === "\u064E" && core[core.length - 2] === TA_MARBUTA) {
    // P.sh. الْعَرَبِيَّةَ -> al-'arabiyyah
    core = core.slice(0, -2) + "ه" + SUKUN;
  } else if (BARE_CONSONANTS_FOR_SUKUN.has(lastChar)) {
    // Shto sukun pas zanores së shkurtër (p.sh. طَالِبْ / شَارِعْ / خَطَأْ) për të shmangur "-un / -an"
    const prevChar = core.length >= 2 ? core[core.length - 2] : "";
    if (SHORT_VOWELS.has(prevChar)) {
      core = core + SUKUN;
    }
  }

  return `${core}${punct}`;
}

function buildGeminiPromptText(rawArabic: string): string {
  const segments = splitArabicSegments(rawArabic).map(prepareGeminiSegment).filter(Boolean);
  return segments.join(" <short pause> ");
}

/**
 * Validon WAV PCM 16-bit (që të mos ruhet kurrë audio e heshtur) dhe shkurton heshtjen e tepërt
 * në fillim/fund me fade të butë për fillim të menjëhershëm pa prerje të fundit.
 */
function trimAndValidateWav(rawBytes: Uint8Array): Uint8Array | null {
  if (rawBytes.length < 44) return null;
  const view = new DataView(rawBytes.buffer, rawBytes.byteOffset, rawBytes.byteLength);
  const riff = String.fromCharCode(rawBytes[0], rawBytes[1], rawBytes[2], rawBytes[3]);
  const wave = String.fromCharCode(rawBytes[8], rawBytes[9], rawBytes[10], rawBytes[11]);
  if (riff !== "RIFF" || wave !== "WAVE") {
    return rawBytes.length >= 512 ? rawBytes : null;
  }

  let audioFormat = 0;
  let numChannels = 1;
  let sampleRate = 24000;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;

  let offset = 12;
  while (offset + 8 <= rawBytes.length) {
    const chunkId = String.fromCharCode(
      rawBytes[offset],
      rawBytes[offset + 1],
      rawBytes[offset + 2],
      rawBytes[offset + 3]
    );
    const chunkSize = view.getUint32(offset + 4, true);
    const bodyStart = offset + 8;

    if (chunkId === "fmt " && bodyStart + 16 <= rawBytes.length) {
      audioFormat = view.getUint16(bodyStart, true);
      numChannels = view.getUint16(bodyStart + 2, true);
      sampleRate = view.getUint32(bodyStart + 4, true);
      bitsPerSample = view.getUint16(bodyStart + 14, true);
    } else if (chunkId === "data") {
      dataOffset = bodyStart;
      dataSize = Math.min(chunkSize, rawBytes.length - bodyStart);
      break;
    }

    offset = bodyStart + chunkSize + (chunkSize % 2);
  }

  if (dataOffset < 0 || dataSize < 512) return null;
  if (audioFormat !== 1 || bitsPerSample !== 16 || numChannels < 1) {
    return rawBytes;
  }

  const bytesPerFrame = numChannels * 2;
  const totalFrames = Math.floor(dataSize / bytesPerFrame);
  if (totalFrames < 100) return null;

  const speechThreshold = 260; // ~ -42 dBFS
  let peak = 0;
  let firstFrame = -1;
  let lastFrame = -1;

  for (let f = 0; f < totalFrames; f++) {
    const pos = dataOffset + f * bytesPerFrame;
    let frameMax = 0;
    for (let ch = 0; ch < numChannels; ch++) {
      const amp = Math.abs(view.getInt16(pos + ch * 2, true));
      if (amp > frameMax) frameMax = amp;
    }
    if (frameMax > peak) peak = frameMax;
    if (frameMax >= speechThreshold) {
      if (firstFrame === -1) firstFrame = f;
      lastFrame = f;
    }
  }

  // Mos prano audio të heshtur/të dëmtuar (< ~ -36 dBFS)
  if (peak < 500 || firstFrame === -1 || lastFrame <= firstFrame) {
    return null;
  }

  const leadFrames = Math.floor(sampleRate * 0.04);
  const tailFrames = Math.floor(sampleRate * 0.10);
  const startFrame = Math.max(0, firstFrame - leadFrames);
  const endFrame = Math.min(totalFrames, lastFrame + tailFrames);
  const outFrames = endFrame - startFrame;
  const outDataSize = outFrames * bytesPerFrame;

  const out = new Uint8Array(44 + outDataSize);
  const outView = new DataView(out.buffer);
  const writeStr = (pos: number, s: string) => {
    for (let i = 0; i < s.length; i++) out[pos + i] = s.charCodeAt(i);
  };

  writeStr(0, "RIFF");
  outView.setUint32(4, 36 + outDataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  outView.setUint32(16, 16, true);
  outView.setUint16(20, 1, true);
  outView.setUint16(22, numChannels, true);
  outView.setUint32(24, sampleRate, true);
  outView.setUint32(28, sampleRate * bytesPerFrame, true);
  outView.setUint16(32, bytesPerFrame, true);
  outView.setUint16(34, 16, true);
  writeStr(36, "data");
  outView.setUint32(40, outDataSize, true);

  const fadeInFrames = Math.min(Math.floor(sampleRate * 0.01), Math.floor(outFrames / 4));
  const fadeOutFrames = Math.min(Math.floor(sampleRate * 0.015), Math.floor(outFrames / 4));

  for (let i = 0; i < outFrames; i++) {
    let gain = 1.0;
    if (fadeInFrames > 0 && i < fadeInFrames) {
      gain = i / fadeInFrames;
    } else if (fadeOutFrames > 0 && i >= outFrames - fadeOutFrames) {
      gain = (outFrames - 1 - i) / fadeOutFrames;
    }

    const srcPos = dataOffset + (startFrame + i) * bytesPerFrame;
    const dstPos = 44 + i * bytesPerFrame;
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = view.getInt16(srcPos + ch * 2, true);
      outView.setInt16(dstPos + ch * 2, Math.round(sample * gain), true);
    }
  }

  return out;
}

async function sha256Short(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function decodeBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function listDriveFilesByMime(
  folderId: string,
  apiKey: string,
  mimeQuery: string
): Promise<DriveFile[]> {
  const files: DriveFile[] = [];
  let pageToken = "";

  do {
    const q = encodeURIComponent(`'${folderId}' in parents and trashed = false and (${mimeQuery})`);
    const fields = encodeURIComponent("nextPageToken,files(id,name,md5Checksum,modifiedTime,mimeType)");
    const url =
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&pageSize=200&key=${encodeURIComponent(apiKey)}` +
      (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : "");

    const res = await fetch(url);
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Google Drive API u kthye me gabim ${res.status}: ${body.slice(0, 200)}`);
    }

    const payload = await res.json();
    if (Array.isArray(payload.files)) {
      files.push(...payload.files);
    }
    pageToken = payload.nextPageToken ?? "";
  } while (pageToken);

  return files;
}

async function synthesizeGeminiTts(
  text: string,
  apiKey: string,
  models: string[],
  voice: string,
  exhaustedModels: Set<string>,
  startedAt: number
): Promise<{ bytes: Uint8Array | null; disabledReason?: string }> {
  for (const model of models) {
    if (exhaustedModels.has(model)) continue;

    for (let attempt = 0; attempt < 2; attempt++) {
      if (Date.now() - startedAt > MAX_RUN_BUDGET_MS) {
        return { bytes: null };
      }

      const res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          model,
          input: [
            {
              type: "user_input",
              content: [
                {
                  type: "text",
                  text,
                  annotations: [{ type: "speech_metadata", style: GEMINI_STYLE_PROMPT }],
                },
              ],
            },
          ],
          response_format: { type: "audio" },
          generation_config: { speech_config: [{ voice }] },
          store: false,
        }),
      });

      if (res.status === 401 || res.status === 403) {
        const body = await res.text();
        return {
          bytes: null,
          disabledReason: `Çelësi GEMINI_API_KEY nuk u pranua (${res.status}): ${body.slice(0, 140)}`,
        };
      }

      if (res.status === 429) {
        const body = await res.text();
        const lower = body.toLowerCase();
        if (lower.includes("per day") || lower.includes("daily")) {
          exhaustedModels.add(model);
          break; // Kalo automatikisht te modeli tjetër falas
        }
        if (attempt === 0 && Date.now() - startedAt + 5_000 < MAX_RUN_BUDGET_MS) {
          await sleep(4_500);
          continue;
        }
        return {
          bytes: null,
          disabledReason: "Kufiri i shpejtësisë Gemini TTS u arrit përkohësisht; vazhdon në sinkronizimin tjetër.",
        };
      }

      if (!res.ok) {
        const body = await res.text();
        console.error(`Gemini TTS error (${model}, ${res.status}): ${body.slice(0, 200)}`);
        if (res.status >= 500 && attempt === 0 && Date.now() - startedAt + 3_000 < MAX_RUN_BUDGET_MS) {
          await sleep(2_500);
          continue;
        }
        return { bytes: null };
      }

      const payload = await res.json();
      const steps = Array.isArray(payload.steps) ? payload.steps : [];
      for (const step of steps) {
        if (step?.type === "model_output" && Array.isArray(step.content)) {
          for (const part of step.content) {
            if (part?.type === "audio" && typeof part.data === "string" && part.data.length > 0) {
              const rawWav = decodeBase64(part.data);
              const cleaned = trimAndValidateWav(rawWav);
              if (cleaned) return { bytes: cleaned };
            }
          }
        }
      }

      console.error(`Gemini TTS (${model}) nuk ktheu audio të vlefshme.`);
      return { bytes: null };
    }
  }

  return {
    bytes: null,
    disabledReason: "Kufiri ditor falas i Gemini TTS u arrit; fjalët e mbetura gjenerohen automatikisht nesër.",
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200 });
  }

  const startedAt = Date.now();
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  const envSecret = Deno.env.get("SYNC_SECRET") ?? "";
  const headerSecret =
    req.headers.get("x-sync-secret") ??
    (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");

  let authorized = Boolean(envSecret && headerSecret === envSecret);
  if (!authorized && headerSecret) {
    const { data: validDbSecret } = await supabase.rpc("verify_sync_secret", {
      candidate: headerSecret,
    });
    authorized = validDbSecret === true;
  }

  if (!authorized) {
    return new Response(JSON.stringify({ ok: false, error: "Pa autorizim." }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const sheetId = Deno.env.get("GOOGLE_SHEET_ID") || DEFAULT_SHEET_ID;
  const sheetTab = Deno.env.get("GOOGLE_SHEET_TAB") || DEFAULT_SHEET_TAB;
  const envFolders = Deno.env.get("GOOGLE_DRIVE_FOLDER_IDS") || Deno.env.get("GOOGLE_DRIVE_FOLDER_ID") || "";
  const driveFolderIds = envFolders
    ? envFolders.split(",").map((s) => s.trim()).filter(Boolean)
    : DEFAULT_DRIVE_FOLDER_IDS;
  const googleApiKey = Deno.env.get("GOOGLE_API_KEY") || "";
  const geminiApiKey = (Deno.env.get("GEMINI_API_KEY") || "").trim();
  const geminiModels = Deno.env.get("GEMINI_TTS_MODEL")
    ? [Deno.env.get("GEMINI_TTS_MODEL")!.trim(), ...DEFAULT_GEMINI_TTS_MODELS.filter((m) => m !== Deno.env.get("GEMINI_TTS_MODEL")!.trim())]
    : DEFAULT_GEMINI_TTS_MODELS;
  const geminiVoice = (Deno.env.get("GEMINI_TTS_VOICE") || DEFAULT_GEMINI_TTS_VOICE).trim();

  try {
    if (!sheetId) {
      throw new Error("GOOGLE_SHEET_ID nuk është vendosur në Supabase Edge Function Secrets.");
    }
    // 1. Lexo dhe valido Google Sheet (tabi "Fjalori")
    const sheetUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetTab)}`;
    const sheetRes = await fetch(sheetUrl);
    if (!sheetRes.ok) {
      throw new Error(`Google Sheets nuk u hap (HTTP ${sheetRes.status}). Kopja e fundit u ruajt.`);
    }

    const csvText = await sheetRes.text();
    const parsedWords = parseFjaloriCsv(csvText);

    // 2. Përditëso public.words duke ruajtur ID-të e përhershme dhe progresin
    const nowIso = new Date().toISOString();
    const upsertRows = parsedWords.map((w) => ({
      ...w,
      is_active: true,
      updated_at: nowIso,
    }));

    const { error: upsertErr } = await supabase
      .from("words")
      .upsert(upsertRows, { onConflict: "id" });

    if (upsertErr) {
      throw new Error(`Gabim gjatë ruajtjes së fjalëve: ${upsertErr.message}`);
    }

    const activeIds = new Set(parsedWords.map((w) => w.id));
    const { data: existingWords, error: existingErr } = await supabase
      .from("words")
      .select("id, arabisht, image_path, image_drive_hash, audio_path, audio_text_hash, is_active");

    if (existingErr) {
      throw new Error(`Gabim gjatë leximit të fjalëve ekzistuese: ${existingErr.message}`);
    }

    const removedIds = (existingWords ?? [])
      .filter((w) => w.is_active && !activeIds.has(w.id))
      .map((w) => w.id);

    if (removedIds.length > 0) {
      await supabase
        .from("words")
        .update({ is_active: false, updated_at: nowIso })
        .in("id", removedIds);
    }

    const existingById = new Map((existingWords ?? []).map((w) => [w.id, w]));

    // 3. Sinkronizo ilustrimet PNG dhe listën e incizimeve MP3 nga Google Drive
    let imagesCopied = 0;
    let imagesRemaining = 0;
    let audioSynced = 0;
    let audioRemaining = 0;
    let audioNote = "";
    let imageNote = "";

    const latestMp3ByWordId = new Map<number, { storageName: string; file: DriveFile; versionHash: string }>();

    if (googleApiKey) {
      const latestImgByWordId = new Map<number, { storageName: string; file: DriveFile; versionHash: string }>();

      for (const folderId of driveFolderIds) {
        const driveFiles = await listDriveFilesByMime(
          folderId,
          googleApiKey,
          "mimeType = 'image/png' or mimeType = 'audio/mpeg' or name contains '.mp3'"
        );
        for (const file of driveFiles) {
          const parsedPng = parseMediaFilename(file.name, "png");
          if (parsedPng && activeIds.has(parsedPng.wordId)) {
            const versionHash = file.md5Checksum || file.modifiedTime || file.id;
            const prev = latestImgByWordId.get(parsedPng.wordId);
            const prevTime = prev?.file.modifiedTime ? Date.parse(prev.file.modifiedTime) : 0;
            const nextTime = file.modifiedTime ? Date.parse(file.modifiedTime) : 0;
            if (!prev || nextTime >= prevTime) {
              latestImgByWordId.set(parsedPng.wordId, {
                storageName: parsedPng.storageName,
                file,
                versionHash,
              });
            }
            continue;
          }

          const parsedMp3 = parseMediaFilename(file.name, "mp3");
          if (parsedMp3 && activeIds.has(parsedMp3.wordId)) {
            const versionHash = `drive:${file.md5Checksum || file.modifiedTime || file.id}`;
            const prev = latestMp3ByWordId.get(parsedMp3.wordId);
            const prevTime = prev?.file.modifiedTime ? Date.parse(prev.file.modifiedTime) : 0;
            const nextTime = file.modifiedTime ? Date.parse(file.modifiedTime) : 0;
            if (!prev || nextTime >= prevTime) {
              latestMp3ByWordId.set(parsedMp3.wordId, {
                storageName: parsedMp3.storageName,
                file,
                versionHash,
              });
            }
          }
        }
      }

      // 3a. Kopjo PNG-të e reja/të përditësuara
      const pendingImages: Array<{ wordId: number; storageName: string; file: DriveFile; versionHash: string }> = [];
      const presentImageIds = new Set<number>();

      for (const [wordId, entry] of latestImgByWordId.entries()) {
        presentImageIds.add(wordId);
        const current = existingById.get(wordId);
        if (!current || current.image_path !== entry.storageName || current.image_drive_hash !== entry.versionHash) {
          pendingImages.push({ wordId, ...entry });
        }
      }

      const imgBatch = pendingImages.slice(0, MAX_IMAGES_PER_RUN);
      imagesRemaining = Math.max(0, pendingImages.length - imgBatch.length);

      for (const item of imgBatch) {
        if (Date.now() - startedAt > MAX_RUN_BUDGET_MS) {
          imagesRemaining = pendingImages.length - imagesCopied;
          break;
        }
        const dlUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(item.file.id)}?alt=media&key=${encodeURIComponent(googleApiKey)}`;
        const imgRes = await fetch(dlUrl);
        if (!imgRes.ok) continue;

        const bytes = new Uint8Array(await imgRes.arrayBuffer());
        if (!isPngBytes(bytes)) continue;

        const { error: uploadErr } = await supabase.storage
          .from("illustrations")
          .upload(item.storageName, bytes, {
            contentType: "image/png",
            cacheControl: "31536000",
            upsert: true,
          });
        if (uploadErr) continue;

        await supabase
          .from("words")
          .update({
            image_path: item.storageName,
            image_drive_file_id: item.file.id,
            image_drive_hash: item.versionHash,
            image_updated_at: new Date().toISOString(),
          })
          .eq("id", item.wordId);

        imagesCopied++;
      }

      const clearedImageIds = (existingWords ?? [])
        .filter((w) => w.image_path && activeIds.has(w.id) && !presentImageIds.has(w.id))
        .map((w) => w.id);

      if (clearedImageIds.length > 0) {
        await supabase
          .from("words")
          .update({
            image_path: null,
            image_drive_file_id: null,
            image_drive_hash: null,
            image_updated_at: nowIso,
          })
          .in("id", clearedImageIds);
      }
    } else {
      imageNote = "GOOGLE_API_KEY nuk është vendosur; sinkronizimi i imazheve nga Drive u anashkalua.";
    }

    // 3b. Sinkronizo Audion (përparësi incizimet .mp3 në Drive; përndryshe Gemini 3.8 TTS .wav)
    const pendingAudio: Array<
      | { kind: "drive"; priority: number; wordId: number; storageName: string; file: DriveFile; hash: string }
      | { kind: "tts"; priority: number; wordId: number; storageName: string; arabisht: string; hash: string }
    > = [];

    for (const word of parsedWords) {
      const current = existingById.get(word.id);
      const driveAudio = latestMp3ByWordId.get(word.id);

      if (driveAudio && googleApiKey) {
        if (!current || current.audio_path !== driveAudio.storageName || current.audio_text_hash !== driveAudio.versionHash) {
          pendingAudio.push({
            kind: "drive",
            priority: 0,
            wordId: word.id,
            storageName: driveAudio.storageName,
            file: driveAudio.file,
            hash: driveAudio.versionHash,
          });
        }
        continue;
      }

      const geminiHash = `${AUDIO_HASH_PREFIX}${await sha256Short(word.arabisht)}`;
      const storageName = `${String(word.id).padStart(3, "0")}.wav`;
      // Fjalët ekzistuese #001–#236 ruajnë hash-in e tyre (me audio_path = null -> MP3 statike në Cloudflare)
      // dhe rigjenerohen automatikisht vetëm kur ndryshohet teksti arabisht ose shtohet një fjalë e re.
      if (!current || current.audio_text_hash !== geminiHash) {
        const hasSpokenJim = splitArabicSegments(word.arabisht).some((seg) => seg.includes("ج"));
        const priority = !current?.audio_path ? 1 : hasSpokenJim ? 2 : 3;
        pendingAudio.push({
          kind: "tts",
          priority,
          wordId: word.id,
          storageName,
          arabisht: word.arabisht,
          hash: geminiHash,
        });
      }
    }

    pendingAudio.sort((a, b) => a.priority - b.priority || a.wordId - b.wordId);

    if (pendingAudio.some((p) => p.kind === "tts") && !geminiApiKey) {
      audioNote = "GEMINI_API_KEY nuk është vendosur ende në Supabase Edge Function Secrets.";
    }

    const audioBatch = pendingAudio.slice(0, MAX_AUDIO_PER_RUN);
    const exhaustedModels = new Set<string>();
    let ttsBlocked = !geminiApiKey;

    for (const item of audioBatch) {
      if (Date.now() - startedAt > MAX_RUN_BUDGET_MS) {
        break;
      }

      let audioBytes: Uint8Array | null = null;
      let contentType = "audio/wav";

      if (item.kind === "drive") {
        const dlUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(item.file.id)}?alt=media&key=${encodeURIComponent(googleApiKey)}`;
        const res = await fetch(dlUrl);
        if (res.ok) {
          audioBytes = new Uint8Array(await res.arrayBuffer());
          contentType = "audio/mpeg";
        }
      } else {
        if (ttsBlocked) continue;
        const promptText = buildGeminiPromptText(item.arabisht);
        if (!promptText) continue;
        const ttsRes = await synthesizeGeminiTts(
          promptText,
          geminiApiKey,
          geminiModels,
          geminiVoice,
          exhaustedModels,
          startedAt
        );
        if (ttsRes.disabledReason) {
          ttsBlocked = true;
          audioNote = ttsRes.disabledReason;
          continue;
        }
        audioBytes = ttsRes.bytes;
        contentType = "audio/wav";
      }

      if (!audioBytes || audioBytes.length < 512) continue;

      const { error: upErr } = await supabase.storage
        .from("audio")
        .upload(item.storageName, audioBytes, {
          contentType,
          cacheControl: "31536000",
          upsert: true,
        });
      if (upErr) {
        console.error(`Audio upload error for ${item.storageName}: ${upErr.message}`);
        continue;
      }

      await supabase
        .from("words")
        .update({
          audio_path: item.storageName,
          audio_text_hash: item.hash,
          audio_updated_at: new Date().toISOString(),
        })
        .eq("id", item.wordId);

      audioSynced++;
    }

    audioRemaining = Math.max(0, pendingAudio.length - audioSynced);

    return new Response(
      JSON.stringify({
        ok: true,
        words_synced: parsedWords.length,
        words_deactivated: removedIds.length,
        images_copied: imagesCopied,
        images_remaining: imagesRemaining,
        audio_synced: audioSynced,
        audio_remaining: audioRemaining,
        note: [imageNote, audioNote].filter(Boolean).join(" | ") || undefined,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("sync-fjalori error:", message);

    return new Response(
      JSON.stringify({
        ok: false,
        error: message,
        fallback_preserved: true,
      }),
      { status: 502, headers: { "Content-Type": "application/json" } }
    );
  }
});
