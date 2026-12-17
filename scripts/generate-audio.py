#!/usr/bin/env python3
"""
Kursi Arabisht — Gjeneruesi i Audios Neural Arabisht (001.mp3–236.mp3)
Përdor Microsoft Neural MSA Arabic (ar-SA-HamedNeural) — 0 €, pa kartë krediti.

Rregullat fonetike të zërit arab:
1. Anti-waqf (zanore të shkurtra fundore َ / ُ / ِ):
   Zërat neuralë arabë automatikisht heqin zanoren fundore para pauzës (p.sh. "كَتَبَ" -> "katab").
   Për këto segmente shtohet fjala mbajtëse glotale ("أَيْضاً" / "أَوْ"), gjendet heshtja e saktë
   akustike (WordBoundary + minimum RMS) dhe pritet me ffmpeg.
2. Ta marbuta fundore (ة):
   Microsoft Arabic G2P e gëlltit "ة" pa zanore në fjalë me tashkeel (p.sh. "طَالِبَة" -> "tālib").
   - Pas ا / آ (si مِبْرَاة / مِمْحَاة / مِرْآة): konvertohet në "هْ" për shqiptim të pastër "-āh".
   - Të gjitha "ة" e tjera fundore pa zanore: marrin fatha "ةَ" që në pauzë shqiptohet pastër "-ah".
3. Bashkëtingëllore fundore pa zanore (p.sh. شَارِع / خَطَأ):
   Merr sukun "ْ" që zëri të mos shtojë rastësisht tanween "-an" (si "shāri'an").
4. Segmente të shumëfishta (/ , — , (ج: ...)):
   Çdo segment gjenerohet veçmas dhe bashkohet me pauzë të pastër 420ms në ffmpeg, pa u përzier.

Përdorimi:
  python3 scripts/generate-audio.py                  # gjeneron vetëm skedarët që mungojnë
  python3 scripts/generate-audio.py --anti-waqf-only # rigjeneron vetëm fjalët anti-waqf
  python3 scripts/generate-audio.py --force          # rigjeneron të gjitha 236 skedarët
"""

import asyncio
import json
import math
import re
import shutil
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

import edge_tts

VOICE = "ar-SA-HamedNeural"
RATE = "-6%"
CONCURRENCY = 5
SEGMENT_GAP_MS = 420
FFMPEG = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"

ROOT = Path(__file__).resolve().parent.parent
WORDS_JSON = ROOT / "app" / "data" / "fallback-words.json"
OUT_DIR = ROOT / "app" / "audio"

SHORT_VOWELS = ("\u064E", "\u064F", "\u0650")  # fatha, damma, kasra
SHADDA = "\u0651"
SUKUN = "\u0652"
TA_MARBUTA = "\u0629"
DIACRITICS_SET = set("\u064B\u064C\u064D\u064E\u064F\u0650\u0651\u0652\u0670")
DIACRITICS_RE = re.compile(r"[\u064B-\u065F\u0670]")
TRAILING_PUNCT_RE = re.compile(r"([\s؟?!.…\"'»«)\]]*)$")

# Consonants that safely take sukun when bare at segment end (excludes ا آ ى ي و ه ة)
BARE_CONSONANTS_FOR_SUKUN = set("ءأؤئبتثجحخدذرزسشصضطظعغفقكلمن")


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


def split_trailing_punct(seg: str) -> tuple[str, str]:
    m = TRAILING_PUNCT_RE.search(seg)
    punct = m.group(1) if m else ""
    core = seg[: len(seg) - len(punct)].strip() if punct else seg.strip()
    return core, punct.strip()


def strip_trailing_punct(seg: str) -> str:
    return split_trailing_punct(seg)[0]


def needs_anti_waqf(seg: str) -> bool:
    core = strip_trailing_punct(seg)
    if not core:
        return False

    ends_short_vowel = core[-1] in SHORT_VOWELS or (
        len(core) >= 2 and core[-1] == SHADDA and core[-2] in SHORT_VOWELS
    )
    if not ends_short_vowel:
        return False

    last_word = core.split()[-1]
    base_letters = DIACRITICS_RE.sub("", last_word)
    if len(base_letters) <= 1:
        # Skip dangling 1-letter prepositions like "بِـ..." (#083)
        return False
    if base_letters[-1] == TA_MARBUTA:
        # Keep natural pausal "-ah" for feminine nouns ending in ةَ (e.g. الْعَرَبِيَّةَ -> al-'arabiyyah)
        return False

    return True


def prepare_plain_segment(seg: str) -> str:
    """Normalize trailing bare ta marbuta (ة) and bare final consonants for clean MSA pronunciation."""
    core, punct = split_trailing_punct(seg)
    if not core:
        return seg

    last_char = core[-1]
    if last_char == TA_MARBUTA:
        prev_char = core[-2] if len(core) >= 2 else ""
        if prev_char in ("ا", "آ"):
            # مِبْرَاة / مِمْحَاة / مِرْآة -> مِبْرَاهْ / مِمْحَاهْ / مِرْآهْ
            core = core[:-1] + "ه" + SUKUN
        else:
            # طَالِبَة / وَحْدَة / سَبُّورَة -> طَالِبَةَ / وَحْدَةَ / سَبُّورَةَ (pausal "-ah")
            core = core + "\u064E"
    elif last_char in BARE_CONSONANTS_FOR_SUKUN:
        # Only add sukun after a short vowel (e.g. شَارِعْ / خَطَأْ) to prevent hallucinated "-an".
        # Never add sukun after a long vowel (ا/آ/و/ي) because that triggers Arabic vowel shortening
        # (e.g. خَالْ -> khal, أَخْوَالْ -> akhwal).
        prev_char = core[-2] if len(core) >= 2 else ""
        if prev_char in SHORT_VOWELS:
            core = core + SUKUN

    return f"{core}{punct}"


def pick_carriers(_seg: str) -> tuple[str, str]:
    # Glottal-stop-initial carriers keep the tongue 100% neutral on the preceding
    # short vowel (-a/-u/-i) with ZERO oral formant bleed.
    return ("أَيْضاً", "أَوْ")


def read_wav_mono_16k(wav_path: Path) -> tuple[list[int], int]:
    data = wav_path.read_bytes()
    idx = data.find(b"data")
    if idx < 0:
        raise RuntimeError(f"Invalid WAV file: {wav_path}")
    pcm = data[idx + 8 :]
    samples = list(struct.unpack(f"<{len(pcm) // 2}h", pcm))
    return samples, 16000


def find_closure_valley_ms(
    wav_path: Path, wb_end_ms: float, search_lo_offset: float = 60.0, search_hi_offset: float = 215.0
) -> tuple[float, float]:
    """Locate the lowest-energy glottal closure right after the final vowel ends."""
    samples, sr = read_wav_mono_16k(wav_path)
    total_ms = len(samples) / sr * 1000.0
    lo_ms = max(0.0, wb_end_ms + search_lo_offset)
    hi_ms = min(total_ms - 80.0, wb_end_ms + search_hi_offset)
    if hi_ms <= lo_ms:
        return min(total_ms - 20.0, wb_end_ms + 120.0), 9999.0

    win = int(sr * 0.008)
    best_ms = lo_ms
    best_rms = float("inf")
    cur_ms = lo_ms
    while cur_ms <= hi_ms:
        s0 = int(cur_ms / 1000.0 * sr)
        chunk = samples[s0 : s0 + win]
        if chunk:
            rms = math.sqrt(sum(x * x for x in chunk) / len(chunk))
            if rms < best_rms:
                best_rms = rms
                best_ms = cur_ms + 4.0
        cur_ms += 2.0
    return best_ms, best_rms


async def synth_raw_with_boundaries(text: str) -> tuple[bytes, list[dict]]:
    comm = edge_tts.Communicate(text, VOICE, rate=RATE, boundary="WordBoundary")
    audio_bytes = bytearray()
    boundaries = []
    async for chunk in comm.stream():
        if chunk["type"] == "audio":
            audio_bytes.extend(chunk["data"])
        elif chunk["type"] == "WordBoundary":
            boundaries.append(
                {
                    "text": chunk["text"],
                    "start_ms": chunk["offset"] / 10000.0,
                    "end_ms": (chunk["offset"] + chunk["duration"]) / 10000.0,
                }
            )
    return bytes(audio_bytes), boundaries


async def synth_segment_anti_waqf(seg: str, tmp_dir: Path, idx: int) -> tuple[Path, float]:
    core = strip_trailing_punct(seg)
    primary_carrier, fallback_carrier = pick_carriers(seg)

    best_result = None
    for attempt_idx, carrier in enumerate((primary_carrier, fallback_carrier)):
        full_text = f"{core} {carrier}"
        audio_bytes, boundaries = await synth_raw_with_boundaries(full_text)
        if len(boundaries) < 2:
            continue

        raw_mp3 = tmp_dir / f"seg_{idx}_{attempt_idx}_raw.mp3"
        raw_wav = tmp_dir / f"seg_{idx}_{attempt_idx}_raw.wav"
        raw_mp3.write_bytes(audio_bytes)

        subprocess.run(
            [FFMPEG, "-y", "-i", str(raw_mp3), "-ar", "16000", "-ac", "1", "-f", "wav", str(raw_wav)],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

        wb_end_ms = boundaries[-2]["end_ms"]
        cut_ms, min_rms = find_closure_valley_ms(raw_wav, wb_end_ms)
        if min_rms > 350:
            cut_ms2, min_rms2 = find_closure_valley_ms(raw_wav, wb_end_ms, 45.0, 250.0)
            if min_rms2 < min_rms:
                cut_ms, min_rms = cut_ms2, min_rms2

        out_wav = tmp_dir / f"seg_{idx}_{attempt_idx}_trim.wav"
        trim_ms = max(wb_end_ms + 25.0, cut_ms - 8.0)
        fade_d = 0.022
        fade_st = max(0.0, trim_ms / 1000.0 - fade_d)
        subprocess.run(
            [
                FFMPEG,
                "-y",
                "-i",
                str(raw_mp3),
                "-t",
                f"{trim_ms / 1000.0:.4f}",
                "-af",
                f"afade=t=out:st={fade_st:.4f}:d={fade_d:.4f},apad=pad_dur=0.12",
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

        if best_result is None or min_rms < best_result[0]:
            best_result = (min_rms, out_wav)
        if min_rms <= 300:
            break

    if best_result is None:
        raise RuntimeError(f"Failed anti-waqf synthesis for segment: {seg}")
    return best_result[1], best_result[0]


async def synth_segment_plain(seg: str, tmp_dir: Path, idx: int) -> Path:
    spoken = prepare_plain_segment(seg)
    raw_mp3 = tmp_dir / f"seg_{idx}_plain.mp3"
    out_wav = tmp_dir / f"seg_{idx}_plain.wav"
    comm = edge_tts.Communicate(spoken, VOICE, rate=RATE)
    await comm.save(str(raw_mp3))
    subprocess.run(
        [
            FFMPEG,
            "-y",
            "-i",
            str(raw_mp3),
            "-af",
            "areverse,silenceremove=start_periods=1:start_silence=0.08:start_threshold=-45dB,areverse,apad=pad_dur=0.08",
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
    return out_wav


def concat_wavs_to_mp3(wav_paths: list[Path], out_mp3: Path, tmp_dir: Path) -> None:
    if len(wav_paths) == 1:
        subprocess.run(
            [FFMPEG, "-y", "-i", str(wav_paths[0]), "-b:a", "64k", str(out_mp3)],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        return

    gap_wav = tmp_dir / "gap.wav"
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


async def synth_one(
    sem: asyncio.Semaphore, word: dict, force: bool, anti_waqf_only: bool
) -> tuple[int, str, float]:
    wid = int(word["id"])
    out_path = OUT_DIR / f"{wid:03d}.mp3"
    segments = split_segments(word["arabisht"])
    use_anti_waqf = any(needs_anti_waqf(s) for s in segments)

    if anti_waqf_only and not use_anti_waqf:
        return wid, "skipped", 0.0
    if not force and not anti_waqf_only and out_path.exists() and out_path.stat().st_size > 512:
        return wid, "skipped", 0.0

    async with sem:
        for attempt in range(3):
            try:
                if len(segments) == 1 and not use_anti_waqf:
                    spoken = prepare_plain_segment(segments[0])
                    comm = edge_tts.Communicate(spoken, VOICE, rate=RATE)
                    await comm.save(str(out_path))
                    if out_path.exists() and out_path.stat().st_size > 512:
                        return wid, "ok", 0.0
                else:
                    with tempfile.TemporaryDirectory(prefix=f"ka_{wid:03d}_") as td:
                        tmp_dir = Path(td)
                        wavs = []
                        max_rms = 0.0
                        for idx, seg in enumerate(segments):
                            if needs_anti_waqf(seg):
                                wpath, rms = await synth_segment_anti_waqf(seg, tmp_dir, idx)
                                wavs.append(wpath)
                                max_rms = max(max_rms, rms)
                            else:
                                wpath = await synth_segment_plain(seg, tmp_dir, idx)
                                wavs.append(wpath)
                        concat_wavs_to_mp3(wavs, out_path, tmp_dir)
                    if out_path.exists() and out_path.stat().st_size > 512:
                        return wid, ("ok-antiwaqf" if use_anti_waqf else "ok"), max_rms
            except Exception as exc:
                if attempt == 2:
                    return wid, f"err: {exc}", 9999.0
                await asyncio.sleep(1.2 * (attempt + 1))
    return wid, "err: empty", 9999.0


async def main():
    force = "--force" in sys.argv
    anti_waqf_only = "--anti-waqf-only" in sys.argv
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    words = json.loads(WORDS_JSON.read_text(encoding="utf-8"))

    sem = asyncio.Semaphore(CONCURRENCY)
    tasks = [synth_one(sem, w, force, anti_waqf_only) for w in words]

    ok = ok_aw = skipped = failed = 0
    high_rms = []
    for fut in asyncio.as_completed(tasks):
        wid, status, max_rms = await fut
        if status == "ok":
            ok += 1
        elif status == "ok-antiwaqf":
            ok_aw += 1
            if max_rms > 300:
                high_rms.append((wid, max_rms))
        elif status == "skipped":
            skipped += 1
        else:
            failed += 1
            print(f"FAILED #{wid:03d}: {status}", file=sys.stderr)

        done = ok + ok_aw + skipped + failed
        if done % 30 == 0 or done == len(words):
            print(
                f"Progress: {done}/{len(words)} (ok={ok}, anti_waqf={ok_aw}, skipped={skipped}, failed={failed})",
                flush=True,
            )

    if high_rms:
        print(f"WARNINGS (valley_rms > 300): {high_rms}", flush=True)
    if failed > 0:
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
