#!/usr/bin/env python3
"""
Gita Sarathi — Mimvox narration pipeline (your own cloned voice).

Drop-in alternative to generate_narration_audio.py (edge-tts): instead of
Microsoft neural voices, this script generates the per-verse narration
(example + action step) with **Mimvox** (https://github.com/tarpetos/mimvox)
running on YOUR computer, so the app speaks in your own voice.

Requirements (on your machine, not on CI/Vercel):
  1. Install Mimvox and set up a voice (record or import).
  2. Settings > API > enable the local API (default http://127.0.0.1:8765),
     or run `mimvox-server` headless.
  3. ffmpeg on PATH (transcodes to the app's mono AAC format).
  4. Run from the repo root:
       python scripts/generate_narration_audio_mimvox.py --voice "Your Voice"
       python scripts/generate_narration_audio_mimvox.py --langs hi --chapters 2

Output: public/audio/{hi,en}/{verse}.m4a — the app's player picks these up
automatically (audio.ts); missing files keep falling back to device TTS.

The narration text MUST match src/lib/gita/verseText.ts narrationText()
exactly, so the played file always matches the option label.

Legal note: Mimvox's OmniVoice weights are CC BY-NC 4.0 — personal,
non-commercial use. Clone only your own voice (or someone who explicitly
agreed). Output carries an inaudible AI watermark by design.

Resume-safe: existing valid .m4a files are skipped. Failures retried once
and reported.
"""

import argparse
import json
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
GAP_SECONDS = 0.35
REPORT_PATH = REPO / "content-review" / "narration-audio-mimvox-report.md"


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


def to_m4a(wav_path: Path, m4a_path: Path) -> None:
    subprocess.run(
        [
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
            "-i", str(wav_path),
            "-ac", "1", "-ar", "24000",
            "-c:a", "aac", "-b:a", "48k",
            "-movflags", "+faststart",
            str(m4a_path),
        ],
        check=True,
    )


def mimvox_speech(api: str, text: str, voice: str | None, timeout: int = 600) -> bytes:
    """POST to Mimvox's OpenAI-compatible speech endpoint; return audio bytes."""
    body: dict = {
        "model": "omnivoice",
        "input": text,
        "response_format": "wav",
    }
    if voice:
        body["voice"] = voice
    req = urllib.request.Request(
        f"{api.rstrip('/')}/v1/audio/speech",
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def gen_one(api: str, voice: str | None, verse_id: str, lang: str, text: str) -> str | None:
    """Generate narration for one verse+language. Returns error string or None."""
    out_dir = REPO / "public" / "audio" / lang
    out_dir.mkdir(parents=True, exist_ok=True)
    m4a = out_dir / f"{verse_id}.m4a"
    if m4a.exists() and m4a.stat().st_size > 8_000 and (duration_of(m4a) or 0) > 2:
        return f"{lang}/{verse_id}: exists"

    raw = m4a.with_suffix(".tmp.wav")
    try:
        audio = mimvox_speech(api, text, voice)
        if len(audio) < 4_000:
            return f"{lang}/{verse_id}: suspiciously small response ({len(audio)} B)"
        raw.write_bytes(audio)
        to_m4a(raw, m4a)
        return None
    except urllib.error.HTTPError as exc:
        detail = ""
        try:
            detail = exc.read().decode("utf-8", "replace")[:150]
        except Exception:  # noqa: BLE001
            pass
        return f"{lang}/{verse_id}: HTTP {exc.code} {detail}"
    except Exception as exc:  # noqa: BLE001
        return f"{lang}/{verse_id}: {type(exc).__name__} {str(exc)[:150]}"
    finally:
        raw.unlink(missing_ok=True)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[1])
    ap.add_argument("--api", default="http://127.0.0.1:8765", help="Mimvox API base URL")
    ap.add_argument("--voice", default=None, help="Mimvox voice name (Settings > Voice)")
    ap.add_argument("--langs", default="hi,en", help="Comma-separated: hi,en")
    ap.add_argument("--chapters", default=None, help="e.g. '1-4,9' (default: all)")
    ap.add_argument("--limit", type=int, default=None, help="Max verses per language (testing)")
    args = ap.parse_args()

    # preflight: is the Mimvox API up?
    try:
        with urllib.request.urlopen(f"{args.api.rstrip('/')}/v1/models", timeout=10) as r:
            print(f"[api] Mimvox reachable: {r.status}")
    except Exception as exc:  # noqa: BLE001
        print(f"[api] Mimvox not reachable at {args.api}: {exc}")
        print("       Start Mimvox and enable Settings > API (or run mimvox-server).")
        return 2

    chapters = range(1, 19)
    if args.chapters:
        chapters = []
        for part in args.chapters.split(","):
            if "-" in part:
                a, b = part.split("-")
                chapters.extend(range(int(a), int(b) + 1))
            elif part.strip():
                chapters.append(int(part))

    verses: list[dict] = []
    for c in sorted(set(chapters)):
        p = REPO / "public" / "data" / f"ch{c:02d}.json"
        if not p.exists():
            print(f"[load] missing {p.name}, skipping")
            continue
        data = json.loads(p.read_text())
        arr = data if isinstance(data, list) else data.get("verses", [])
        verses.extend(arr)
    print(f"[load] {len(verses)} verses from chapters {sorted(set(chapters))}", flush=True)

    langs = [l.strip() for l in args.langs.split(",") if l.strip()]
    text_of = {"hi": narration_text_hi, "en": narration_text_en}

    jobs: list[tuple[str, str, str]] = []
    for lang in langs:
        if lang not in text_of:
            print(f"[skip] unknown lang {lang}")
            continue
        for v in verses:
            text = text_of[lang](v).strip()
            if text:
                jobs.append((lang, v["id"], text))
        if args.limit:
            jobs = [j for j in jobs if j[0] != lang][:args.limit] + [
                j for j in jobs if j[0] != lang
            ]
    print(f"[plan] {len(jobs)} narration files", flush=True)

    failures: list[str] = []
    done = skipped = 0
    for i, (lang, vid, text) in enumerate(jobs, 1):
        err = gen_one(args.api, args.voice, vid, lang, text)
        if err is None:
            done += 1
        elif err.endswith(": exists"):
            skipped += 1
        else:
            failures.append(err)
            time.sleep(1.0)
            err2 = gen_one(args.api, args.voice, vid, lang, text)  # retry once
            if err2 is None:
                done += 1
                failures.pop()
            elif not err2.endswith(": exists"):
                print(f"[fail] {err2}", flush=True)
        if i % 10 == 0:
            print(f"[progress] {i}/{len(jobs)} (done={done} skipped={skipped})", flush=True)
        time.sleep(GAP_SECONDS)

    print(f"[done] generated={done} skipped={skipped} failed={len(failures)}", flush=True)

    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(
        "# Mimvox narration audio report\n\n"
        f"- generated_at: {datetime.now(timezone.utc).isoformat()}\n"
        f"- api: {args.api}  voice: {args.voice or '(default)'}\n"
        f"- generated: {done}  skipped: {skipped}  failed: {len(failures)}\n\n"
        + ("\n".join(f"- {f}" for f in failures) if failures else "- no failures\n"),
        encoding="utf-8",
    )
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
