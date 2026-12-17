#!/usr/bin/env python3
"""
Kursi Arabisht — Gjeneruesi i Audios Studio me Gemini 3.8 TTS (001.mp3–236.mp3)
-------------------------------------------------------------------------------------------
Përdor zërin natyral arab "ar-001-tutor-2" (mësues i arabishtes standarde MSA me shqiptim të
pastër klasik/saudit të shkronjës ج /dʒ/) në Gemini 3.8 TTS (Free Tier i Google AI Studio).

Për të qëndruar brenda kufijve falas (RPD/RPM), skripti grupon ~22 segmente në 1 thirrje API
të ndara me `<long pause> <long pause>`, i ndan saktësisht me `ffmpeg silencedetect` me
verifikim 100% të numrit të segmenteve, dhe bashkon fjalët me shumë pjesë me pauzë 420ms.

Përdorimi:
  GEMINI_API_KEY=... python3 scripts/generate-audio-gemini.py --force
  GEMINI_API_KEY=... python3 scripts/generate-audio-gemini.py            # vetëm fjalët që mungojnë
"""

from __future__ import annotations

import base64
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

MODELS_ORDER = [
    os.environ.get("GEMINI_TTS_MODEL", "gemini-3.8-flash-lite-tts"),
    "gemini-3.8-flash-tts",
]
VOICE = os.environ.get("GEMINI_TTS_VOICE", "ar-001-tutor-2")
BATCH_SIZE = 28
SEGMENT_GAP_MS = 420
INTER_CALL_SLEEP_SEC = 4.5
FFMPEG = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"

ROOT = Path(__file__).resolve().parent.parent
WORDS_JSON = ROOT / "app" / "data" / "fallback-words.json"
OUT_DIR = ROOT / "app" / "audio"

SHORT_VOWELS = ("\u064E", "\u064F", "\u0650")
SUKUN = "\u0652"
TA_MARBUTA = "\u0629"
BARE_CONSONANTS_FOR_SUKUN = set("ءأؤئبتثجحخدذرزسشصضطظعغفقكلمن")
TRAILING_PUNCT_RE = re.compile(r"([\s؟?!.…\"'»«)\]]*)$")

STYLE_PROMPT = (
    "Warm, clear, unhurried Saudi Arabian Modern Standard Arabic (Fusha) teacher from Riyadh. "
    "Pronounce the letter ج (Jim) firmly as a crisp affricate /dʒ/ (like 'j' in 'jam', classical Hijazi/Najdi pronunciation), "
    "never as soft 'zh' (/ʒ/). "
    "Use natural pausal form on bare nouns without adding unwritten tanween (-un / -tun); "
    "pronounce feminine endings هْ / ة softly as -ah (e.g., talibah, sabburah, wahdah). "
    "Whenever a verb, pronoun, or phrase has an explicit written final short vowel (َ ُ ِ), "
    "pronounce that final -a, -u, or -i clearly (e.g., ayna taskunu, kataba, yaktubu, anta, anti, kayfa haluka). "
    "Keep a clean, completely silent pause wherever <long pause> appears."
)


def split_segments(raw: str) -> list[str]:
    clean = re.sub(r"\.{2,}|…", " ", str(raw or ""))
    clean = clean.replace("ـ", "").strip()

    note_part = ""
    m = re.match(r"^(.*?)\s*\(([^)]+)\)\s*$", clean)
    if m and m.group(1).strip():
        clean = m.group(1).strip()
        note_part = re.sub(r"^\s*(?:ج|مثنى|الجمع)\s*[:：]\s*", "", m.group(2)).strip()

    segments = [s.strip() for s in re.split(r"\s*(?:/|—)\s*", clean) if s.strip()]
    if note_part:
        segments.extend(s.strip() for s in re.split(r"\s*/\s*", note_part) if s.strip())
    return segments


def prepare_gemini_segment(seg: str) -> str:
    """Përgatit segmentin për shqiptim të pastër pausal në emra dhe zanore të plota në folje."""
    m = TRAILING_PUNCT_RE.search(seg)
    punct = m.group(1).strip() if m else ""
    core = seg[: len(seg) - len(m.group(1))].strip() if m else seg.strip()
    if not core:
        return seg

    # Hiq presjen e brendshme arabe "،" që të mos krijojë pauzë të gjatë brenda një fjalie (#229)
    core = core.replace("،", " ")
    core = re.sub(r"\s+", " ", core).strip()

    last_char = core[-1]
    if last_char == TA_MARBUTA:
        # Konverto ة fundore pa zanore në هْ për shqiptim të pastër "-ah" (jo "-tun")
        core = core[:-1] + "ه" + SUKUN
    elif len(core) >= 2 and core[-1] == "\u064E" and core[-2] == TA_MARBUTA:
        # P.sh. الْعَرَبِيَّةَ (#111) -> al-'arabiyyah
        core = core[:-2] + "ه" + SUKUN
    elif last_char in BARE_CONSONANTS_FOR_SUKUN:
        # Shto sukun pas zanores së shkurtër (p.sh. طَالِبْ / شَارِعْ / خَطَأْ) për të shmangur "-un / -an"
        prev_char = core[-2] if len(core) >= 2 else ""
        if prev_char in SHORT_VOWELS:
            core = core + SUKUN

    return f"{core}{punct}"


def call_gemini_tts(api_key: str, text: str, exhausted_models: set[str], max_retries: int = 4) -> bytes:
    for model in MODELS_ORDER:
        if model in exhausted_models:
            continue
        payload = {
            "model": model,
            "input": [
                {
                    "type": "user_input",
                    "content": [
                        {
                            "type": "text",
                            "text": text,
                            "annotations": [{"type": "speech_metadata", "style": STYLE_PROMPT}],
                        }
                    ],
                }
            ],
            "response_format": {"type": "audio"},
            "generation_config": {"speech_config": [{"voice": VOICE}]},
            "store": False,
        }
        body = json.dumps(payload).encode("utf-8")

        for attempt in range(max_retries):
            req = urllib.request.Request(
                "https://generativelanguage.googleapis.com/v1beta/interactions",
                data=body,
                headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=120) as resp:
                    data = json.loads(resp.read().decode("utf-8"))
                for step in data.get("steps", []):
                    if step.get("type") == "model_output":
                        for c in step.get("content", []):
                            if c.get("type") == "audio" and c.get("data"):
                                return base64.b64decode(c["data"])
                raise RuntimeError("No audio payload in Gemini response")
            except urllib.error.HTTPError as e:
                err_body = e.read().decode("utf-8", errors="replace")
                if e.code == 429:
                    if "per day" in err_body.lower():
                        print(f"  [{model}] daily quota reached; switching to next model...", flush=True)
                        exhausted_models.add(model)
                        break
                    wait = 15 * (attempt + 1)
                    print(f"  [429 RPM on {model}] waiting {wait}s before retry...", flush=True)
                    time.sleep(wait)
                    continue
                if e.code >= 500 and attempt < max_retries - 1:
                    time.sleep(4 * (attempt + 1))
                    continue
                raise RuntimeError(f"HTTP {e.code}: {err_body[:400]}")

    raise DailyQuotaExhaustedError("Daily free-tier quota exhausted on all configured Gemini TTS models.")


def detect_speech_spans(wav_path: Path, noise_db: int, min_sil_dur: float) -> tuple[list[tuple[float, float]], float]:
    proc = subprocess.run(
        [FFMPEG, "-i", str(wav_path), "-af", f"silencedetect=noise={noise_db}dB:d={min_sil_dur:.2f}", "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    sil_starts = [float(m) for m in re.findall(r"silence_start:\s*([0-9.]+)", proc.stderr)]
    sil_ends = [float(m) for m in re.findall(r"silence_end:\s*([0-9.]+)", proc.stderr)]
    dur_m = re.search(r"Duration:\s*(\d+):(\d+):([0-9.]+)", proc.stderr)
    total_dur = (
        int(dur_m.group(1)) * 3600 + int(dur_m.group(2)) * 60 + float(dur_m.group(3))
        if dur_m
        else 0.0
    )

    silences = [(st, sil_ends[i] if i < len(sil_ends) else total_dur) for i, st in enumerate(sil_starts)]
    spans = []
    cur = 0.0
    for st, en in silences:
        if st - cur >= 0.16:
            spans.append((max(0.0, cur - 0.035), min(total_dur, st + 0.055)))
        cur = en
    if total_dur - cur >= 0.16:
        spans.append((max(0.0, cur - 0.035), total_dur))
    return spans, total_dur


def split_batch_wav(wav_path: Path, expected_count: int) -> list[tuple[float, float]] | None:
    if expected_count == 1:
        spans, total_dur = detect_speech_spans(wav_path, -38, 0.5)
        if not spans:
            return [(0.0, total_dur)]
        return [(spans[0][0], spans[-1][1])]

    # Provo kombinime të pastra të heshtjes derisa numri i segmenteve të përputhet saktësisht
    for noise_db in (-38, -35, -42, -32):
        for min_dur in (0.62, 0.55, 0.72, 0.48, 0.85, 0.42, 0.95):
            spans, _ = detect_speech_spans(wav_path, noise_db, min_dur)
            if len(spans) == expected_count:
                # Verifiko kohëzgjatje të arsyeshme (asnjë segment tepër i shkurtër ose i bashkuar)
                if all(0.18 <= (e - s) <= 6.5 for s, e in spans):
                    return spans
    return None


def extract_segment_wav(batch_wav: Path, start_s: float, end_s: float, out_wav: Path) -> None:
    dur = max(0.15, end_s - start_s)
    fade_out_st = max(0.0, dur - 0.018)
    # CRITICAL: -ss BEFORE -i + asetpts=PTS-STARTPTS resets timestamps to 0 so afade never mutes later segments!
    subprocess.run(
        [
            FFMPEG,
            "-y",
            "-ss",
            f"{start_s:.4f}",
            "-i",
            str(batch_wav),
            "-t",
            f"{dur:.4f}",
            "-af",
            f"asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.012,afade=t=out:st={fade_out_st:.4f}:d=0.018,apad=pad_dur=0.09",
            "-ar",
            "24000",
            "-ac",
            "1",
            "-f",
            "wav",
            str(out_wav),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    # Verify non-silent audio
    chk = subprocess.run(
        [FFMPEG, "-i", str(out_wav), "-af", "volumedetect", "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    m = re.search(r"max_volume:\s*(-?[0-9.]+)\s*dB", chk.stderr)
    max_db = float(m.group(1)) if m else -99.0
    if max_db < -35.0:
        raise RuntimeError(f"Silent segment detected ({max_db:.1f} dB) in {out_wav.name}")


def synth_segments_recursive(
    api_key: str,
    batch: list[tuple[int, int, str]],  # (word_id, seg_idx, prepared_text)
    tmp_dir: Path,
    seg_wavs: dict[tuple[int, int], Path],
    stats: dict,
    exhausted_models: set[str],
) -> None:
    text = " <long pause> <long pause> ".join(item[2] for item in batch)
    stats["calls"] += 1
    call_id = stats["calls"]
    print(f"  [API call #{call_id}] Synthesizing {len(batch)} segments (#{batch[0][0]:03d}..#{batch[-1][0]:03d})...", flush=True)

    wav_bytes = call_gemini_tts(api_key, text, exhausted_models)
    batch_wav = tmp_dir / f"call_{call_id}.wav"
    batch_wav.write_bytes(wav_bytes)

    spans = split_batch_wav(batch_wav, len(batch))
    if spans is not None:
        for (wid, sidx, _), (st, en) in zip(batch, spans):
            out_wav = tmp_dir / f"seg_{wid:03d}_{sidx}.wav"
            extract_segment_wav(batch_wav, st, en, out_wav)
            seg_wavs[(wid, sidx)] = out_wav
        print(f"    -> Split cleanly: {len(spans)}/{len(batch)} segments OK", flush=True)
        time.sleep(INTER_CALL_SLEEP_SEC)
        return

    if len(batch) == 1:
        wid, sidx, _ = batch[0]
        out_wav = tmp_dir / f"seg_{wid:03d}_{sidx}.wav"
        subprocess.run(
            [FFMPEG, "-y", "-i", str(batch_wav), "-ar", "24000", "-ac", "1", "-f", "wav", str(out_wav)],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        seg_wavs[(wid, sidx)] = out_wav
        time.sleep(INTER_CALL_SLEEP_SEC)
        return

    # Ndaj grupin në gjysmë dhe rigjenero saktë
    mid = len(batch) // 2
    print(f"    -> Count mismatch on batch of {len(batch)}; bisecting into {mid} + {len(batch) - mid}...", flush=True)
    time.sleep(INTER_CALL_SLEEP_SEC)
    synth_segments_recursive(api_key, batch[:mid], tmp_dir, seg_wavs, stats, exhausted_models)
    synth_segments_recursive(api_key, batch[mid:], tmp_dir, seg_wavs, stats, exhausted_models)


def concat_word_wavs_to_mp3(wav_paths: list[Path], out_mp3: Path, tmp_dir: Path) -> None:
    if len(wav_paths) == 1:
        subprocess.run(
            [FFMPEG, "-y", "-i", str(wav_paths[0]), "-b:a", "64k", str(out_mp3)],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        return

    gap_wav = tmp_dir / "gap_420ms.wav"
    if not gap_wav.exists():
        subprocess.run(
            [
                FFMPEG,
                "-y",
                "-f",
                "lavfi",
                "-i",
                "anullsrc=r=24000:cl=mono",
                "-t",
                f"{SEGMENT_GAP_MS / 1000.0:.3f}",
                str(gap_wav),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

    inputs = []
    for i, wp in enumerate(wav_paths):
        inputs.extend(["-i", str(wp)])
        if i < len(wav_paths) - 1:
            inputs.extend(["-i", str(gap_wav)])

    n_inputs = len(wav_paths) * 2 - 1
    filter_str = "".join(f"[{i}:a]" for i in range(n_inputs)) + f"concat=n={n_inputs}:v=0:a=1[out]"
    subprocess.run(
        [FFMPEG, "-y", *inputs, "-filter_complex", filter_str, "-map", "[out]", "-b:a", "64k", str(out_mp3)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def has_spoken_jim(raw: str) -> bool:
    return any("ج" in seg for seg in split_segments(raw))


class DailyQuotaExhaustedError(RuntimeError):
    pass


def main():
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        print("Error: GEMINI_API_KEY environment variable is required.", file=sys.stderr)
        sys.exit(1)

    force = "--force" in sys.argv
    jim_first = "--jim-first" in sys.argv
    state_file: Path | None = None
    if "--state-file" in sys.argv:
        idx = sys.argv.index("--state-file")
        if idx + 1 < len(sys.argv):
            state_file = Path(sys.argv[idx + 1])

    done_ids: set[int] = set()
    if state_file and state_file.exists():
        try:
            done_ids = {int(x) for x in json.loads(state_file.read_text(encoding="utf-8"))}
        except Exception:
            done_ids = set()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    words = json.loads(WORDS_JSON.read_text(encoding="utf-8"))

    target_words = []
    for w in words:
        wid = int(w["id"])
        if state_file and wid in done_ids:
            continue
        out_mp3 = OUT_DIR / f"{wid:03d}.mp3"
        if force or state_file or not (out_mp3.exists() and out_mp3.stat().st_size > 512):
            target_words.append(w)

    if not target_words:
        print("All 236 MP3s already completed.")
        return

    if jim_first:
        target_words.sort(key=lambda w: (0 if has_spoken_jim(w["arabisht"]) else 1, int(w["id"])))

    # Grupo fjalët e plota në grupe me ~BATCH_SIZE segmente që çdo grup të ruhet menjëherë në disk
    word_batches: list[list[dict]] = []
    cur_batch: list[dict] = []
    cur_seg_count = 0
    for w in target_words:
        n_segs = len(split_segments(w["arabisht"]))
        if cur_batch and cur_seg_count + n_segs > BATCH_SIZE:
            word_batches.append(cur_batch)
            cur_batch = []
            cur_seg_count = 0
        cur_batch.append(w)
        cur_seg_count += n_segs
    if cur_batch:
        word_batches.append(cur_batch)

    total_segs = sum(len(split_segments(w["arabisht"])) for w in target_words)
    print(
        f"Generating {len(target_words)} words ({total_segs} segments) in {len(word_batches)} word-batches using {MODELS_ORDER} / {VOICE}...",
        flush=True,
    )

    stats = {"calls": 0}
    exhausted_models: set[str] = set()
    written = 0
    quota_hit = False
    with tempfile.TemporaryDirectory(prefix="ka_gemini_tts_") as td:
        tmp_dir = Path(td)
        for b_idx, w_batch in enumerate(word_batches, 1):
            batch_segs: list[tuple[int, int, str]] = []
            word_seg_counts: dict[int, int] = {}
            for w in w_batch:
                wid = int(w["id"])
                segs = split_segments(w["arabisht"])
                word_seg_counts[wid] = len(segs)
                for sidx, seg in enumerate(segs):
                    batch_segs.append((wid, sidx, prepare_gemini_segment(seg)))

            seg_wavs: dict[tuple[int, int], Path] = {}
            try:
                synth_segments_recursive(api_key, batch_segs, tmp_dir, seg_wavs, stats, exhausted_models)
            except DailyQuotaExhaustedError as exc:
                print(f"  Paused on batch {b_idx}/{len(word_batches)}: {exc}", flush=True)
                quota_hit = True
                break

            for w in w_batch:
                wid = int(w["id"])
                wavs = [seg_wavs[(wid, sidx)] for sidx in range(word_seg_counts[wid])]
                concat_word_wavs_to_mp3(wavs, OUT_DIR / f"{wid:03d}.mp3", tmp_dir)
                done_ids.add(wid)
                written += 1

            if state_file:
                state_file.parent.mkdir(parents=True, exist_ok=True)
                state_file.write_text(json.dumps(sorted(done_ids)), encoding="utf-8")

            print(
                f"  Batch {b_idx}/{len(word_batches)} saved ({written}/{len(target_words)} words done; total tracked: {len(done_ids)})",
                flush=True,
            )

    remaining = len(target_words) - written
    print(
        f"{'Paused (quota)' if quota_hit else 'Done'}! Wrote {written} studio MP3 files in {stats['calls']} Gemini TTS API calls. Remaining: {remaining}.",
        flush=True,
    )
    if quota_hit:
        sys.exit(2)


if __name__ == "__main__":
    main()
