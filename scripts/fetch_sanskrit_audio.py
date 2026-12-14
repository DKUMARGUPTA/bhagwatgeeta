#!/usr/bin/env python3
"""
Gita Sarathi — Sanskrit verse audio pipeline.

Source: HuggingFace dataset `JDhruv14/Bhagavad-Gita_Audio` (Apache-2.0),
701 verse-aligned human chant recordings, 44.1 kHz WAV.

Pipeline:
  1. Download the 15 parquet shards (~3.3 GB).
  2. Extract each row's WAV bytes; verify text alignment against our release
     data (normalized Devanagari similarity >= 0.85) so the wrong recording
     can never ship.
  3. Convert to mono 32 kHz AAC 48 kbps (.m4a) — universally playable,
     offline-friendly size (~60 MB total).
  4. Emit public/data/audio-manifest.json + alignment report; delete shards.

Resume-safe: existing verified outputs are kept, shards are deleted when done.
"""

import difflib
import io
import json
import shutil
import subprocess
import sys
import unicodedata
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path

import pyarrow.parquet as pq

REPO = Path(__file__).resolve().parent.parent
OUT_DIR = REPO / "public" / "audio" / "sa"
TMP_DIR = Path("/home/z/audio-shards")
MANIFEST_PATH = REPO / "public" / "data" / "audio-manifest.json"
REPORT_PATH = REPO / "content-review" / "audio-alignment-report.md"
BASE_URL = "https://huggingface.co/datasets/JDhruv14/Bhagavad-Gita_Audio/resolve/main/data/train-{i:05d}-of-00015.parquet"
SIM_THRESHOLD = 0.85
AAC_BITRATE = "48k"


def norm_devanagari(text: str) -> str:
    return "".join(
        ch
        for ch in unicodedata.normalize("NFC", text or "")
        if "\u0900" <= ch <= "\u097F"
    )


def load_our_verses() -> dict[str, str]:
    out = {}
    for c in range(1, 19):
        data = json.loads((REPO / f"public/data/ch{c:02d}.json").read_text())
        arr = data if isinstance(data, list) else data.get("verses", [])
        for v in arr:
            out[f"{v['chapter']}_{v['verse']}"] = norm_devanagari(v["sanskrit"])
    return out


def download_shard(i: int) -> Path:
    dest = TMP_DIR / f"train-{i:05d}-of-00015.parquet"
    if dest.exists() and dest.stat().st_size > 100_000_000:
        return dest
    url = BASE_URL.format(i=i)
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "gita-sarathi/0.1"})
            with urllib.request.urlopen(req, timeout=600) as resp, open(dest, "wb") as fh:
                shutil.copyfileobj(resp, fh)
            return dest
        except Exception as exc:  # noqa: BLE001
            if attempt == 3:
                raise
            print(f"[shard {i}] retry {attempt + 1}: {exc}", flush=True)
    raise RuntimeError(f"unreachable shard {i}")


def wav_to_aac(wav_bytes: bytes, dest: Path) -> float:
    """Convert WAV bytes to mono AAC .m4a; returns duration seconds."""
    proc = subprocess.run(
        [
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
            "-f", "wav", "-i", "pipe:0",
            "-ac", "1", "-ar", "32000",
            "-c:a", "aac", "-b:a", AAC_BITRATE,
            "-movflags", "+faststart",
            str(dest),
        ],
        input=wav_bytes,
        capture_output=True,
        check=True,
    )
    probe = subprocess.run(
        [
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", str(dest),
        ],
        capture_output=True, text=True, check=True,
    )
    return float(probe.stdout.strip())


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    TMP_DIR.mkdir(parents=True, exist_ok=True)

    our = load_our_verses()
    print(f"[load] {len(our)} verses from release data", flush=True)

    manifest_verses: dict[str, dict] = {}
    mismatches: list[dict] = []
    missing_in_dataset: list[str] = []
    written = 0

    for shard_idx in range(15):
        shard = download_shard(shard_idx)
        table = pq.read_table(shard, columns=["shloka_id", "sanskrit", "audio"])
        rows = table.to_pylist()
        print(f"[shard {shard_idx}] {len(rows)} rows", flush=True)

        tasks = []
        with ThreadPoolExecutor(max_workers=8) as pool:
            for row in rows:
                sid = str(row["shloka_id"]).strip()
                expected = our.get(sid)
                if expected is None:
                    missing_in_dataset.append(sid)
                    continue
                got = norm_devanagari(row.get("sanskrit") or "")
                ratio = difflib.SequenceMatcher(None, got, expected).ratio()
                if ratio < SIM_THRESHOLD:
                    mismatches.append({"id": sid, "ratio": round(ratio, 3)})
                    continue
                dest = OUT_DIR / f"{sid.replace('_', '.')}.m4a"
                if dest.exists() and dest.stat().st_size > 20_000:
                    manifest_verses[sid] = {"existing": True}
                    continue
                wav_bytes = (row.get("audio") or {}).get("bytes")
                if not wav_bytes:
                    mismatches.append({"id": sid, "ratio": ratio, "error": "no audio bytes"})
                    continue
                tasks.append((sid, wav_bytes, dest, pool.submit(wav_to_aac, wav_bytes, dest)))

            for sid, _wav, dest, fut in tasks:
                try:
                    dur = fut.result()
                    manifest_verses[sid] = {"dur": round(dur, 2), "bytes": dest.stat().st_size}
                    written += 1
                except Exception as exc:  # noqa: BLE001
                    mismatches.append({"id": sid, "error": str(exc)[:200]})

        shard.unlink(missing_ok=True)
        print(f"[shard {shard_idx}] done; total written={written}", flush=True)

    TMP_DIR.rmdir()
    total_dur = round(sum(v.get("dur", 0) for v in manifest_verses.values()), 1)
    manifest = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "sanskrit_audio": {
            "source": "HuggingFace dataset JDhruv14/Bhagavad-Gita_Audio",
            "license": "Apache-2.0",
            "note": "Verse-aligned human chant recordings, 44.1 kHz; re-encoded to mono 32 kHz AAC 48 kbps.",
            "files": len(manifest_verses),
            "total_seconds": total_dur,
            "verses": manifest_verses,
        },
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=1))

    REPORT_PATH.write_text(
        "# Sanskrit audio alignment report\n\n"
        f"- generated_at: {datetime.now(timezone.utc).isoformat(timespec='seconds')}\n"
        f"- dataset: JDhruv14/Bhagavad-Gita_Audio (Apache-2.0), 701 rows\n"
        f"- files written: {len(manifest_verses)} / 701\n"
        f"- total duration: {total_dur}s\n"
        f"- similarity threshold: {SIM_THRESHOLD} (normalized Devanagari)\n\n"
        f"## Skipped (below threshold / errors) — {len(mismatches)}\n"
        + "".join(f"- {m}\n" for m in mismatches)
        + f"\n## IDs not in our numbering — {len(missing_in_dataset)}\n"
        + "".join(f"- {m}\n" for m in missing_in_dataset),
        encoding="utf-8",
    )
    print(f"[done] files={len(manifest_verses)} mismatches={len(mismatches)} missing={len(missing_in_dataset)}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
