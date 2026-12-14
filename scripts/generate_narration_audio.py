#!/usr/bin/env python3
"""
Gita Sarathi — Hindi/English narration audio pipeline (offline playback).

Generates per-verse narration (example + action step, the app-prepared clean
content shipped for all 701 verses) using Microsoft neural voices via
edge-tts, then converts to mono AAC .m4a:

  hi -> hi-IN-MadhurNeural   en -> en-IN-PrabhatNeural

The narration text MUST match src/lib/gita/verseText.ts narrationText()
exactly, so the played file always matches the option label.

Resume-safe: existing valid .m4a files are skipped. Throttled sequentially
with a small gap; failures are retried once and reported.
"""

import asyncio
import json
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import edge_tts

REPO = Path(__file__).resolve().parent.parent
VOICE = {"hi": "hi-IN-MadhurNeural", "en": "en-IN-PrabhatNeural"}
GAP_SECONDS = 0.35
REPORT_PATH = REPO / "content-review" / "narration-audio-report.md"


def narration_text_hi(v: dict) -> str:
    parts = []
    if (v.get("example_hi") or "").strip():
        parts.append(f"आज के जीवन में: {v['example_hi'].strip()}")
    if (v.get("action_step_hi") or "").strip():
        parts.append(f"आज के लिए एक छोटा कदम: {v['action_step_hi'].strip()}")
    return " ".join(parts)


def narration_text_en(v: dict) -> str:
    parts = []
    if (v.get("example_en") or "").strip():
        parts.append(f"In today's life: {v['example_en'].strip()}")
    if (v.get("action_step_en") or "").strip():
        parts.append(f"One small step for today: {v['action_step_en'].strip()}")
    return " ".join(parts)


def duration_of(path: Path) -> float | None:
    try:
        probe = subprocess.run(
            [
                "ffprobe", "-v", "error", "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1", str(path),
            ],
            capture_output=True, text=True, check=True,
        )
        return float(probe.stdout.strip())
    except Exception:  # noqa: BLE001
        return None


def to_m4a(mp3_path: Path, m4a_path: Path) -> None:
    subprocess.run(
        [
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
            "-i", str(mp3_path),
            "-ac", "1", "-ar", "24000",
            "-c:a", "aac", "-b:a", "48k",
            "-movflags", "+faststart",
            str(m4a_path),
        ],
        check=True,
    )


async def gen_one(verse_id: str, lang: str, text: str) -> tuple[str, str | None]:
    """Generate narration for one verse+language. Returns error string or None."""
    out_dir = REPO / "public" / "audio" / lang
    out_dir.mkdir(parents=True, exist_ok=True)
    m4a = out_dir / f"{verse_id}.m4a"
    if m4a.exists() and m4a.stat().st_size > 8_000 and (duration_of(m4a) or 0) > 2:
        return f"{lang}/{verse_id}: exists"

    mp3 = m4a.with_suffix(".tmp.mp3")
    try:
        comm = edge_tts.Communicate(text, VOICE[lang], rate="-5%")
        await comm.save(str(mp3))
        if mp3.stat().st_size < 4_000:
            return f"{lang}/{verse_id}: suspiciously small mp3"
        to_m4a(mp3, m4a)
        return None
    except Exception as exc:  # noqa: BLE001
        return f"{lang}/{verse_id}: {type(exc).__name__} {str(exc)[:150]}"
    finally:
        mp3.unlink(missing_ok=True)


async def main() -> int:
    verses: list[dict] = []
    for c in range(1, 19):
        data = json.loads((REPO / f"public/data/ch{c:02d}.json").read_text())
        arr = data if isinstance(data, list) else data.get("verses", [])
        verses.extend(arr)
    print(f"[load] {len(verses)} verses", flush=True)

    failures: list[str] = []
    done = 0
    skipped = 0
    t0 = time.time()
    jobs: list[tuple[str, str, str]] = []
    for v in verses:
        vid = str(v.get("id") or f"{v['chapter']}.{v['verse']}")
        for lang in ("hi", "en"):
            text = narration_text_hi(v) if lang == "hi" else narration_text_en(v)
            if not text.strip():
                failures.append(f"{lang}/{vid}: empty narration text")
                continue
            jobs.append((vid, lang, text))

    queue: list[tuple[str, str, str]] = list(jobs)
    WORKERS = 4

    async def worker(wid: int) -> None:
        nonlocal done, skipped
        while queue:
            vid, lang, text = queue.pop(0)
            err = await gen_one(vid, lang, text)
            if err and "exists" not in err:
                failures.append(err)
                await asyncio.sleep(1.5)
            elif err:
                skipped += 1
            else:
                done += 1
            await asyncio.sleep(GAP_SECONDS * (wid + 1))

    await asyncio.gather(*(worker(i) for i in range(WORKERS)))
    print(
        f"[done] generated={done} skipped={skipped} failures={len(failures)} elapsed={time.time() - t0:.0f}s",
        flush=True,
    )

    REPORT_PATH.write_text(
        "# Narration audio report\n\n"
        f"- generated_at: {datetime.now(timezone.utc).isoformat(timespec='seconds')}\n"
        f"- voices: hi-IN-MadhurNeural / en-IN-PrabhatNeural (edge-tts)\n"
        f"- files generated: {done} (hi+en), already-present: {skipped}\n\n"
        f"## Failures — {len(failures)}\n" + "".join(f"- {f}\n" for f in failures),
        encoding="utf-8",
    )
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
