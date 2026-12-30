#!/usr/bin/env python3
"""Katha Cinema audio pipeline:
1. Synthesize tanpura ambient drone (license-free, numpy)
2. edge-tts narration per scene (hi + en) with word-timing SRT
3. Mix narration + tanpura bed (ffmpeg)
4. Parse SRT -> caption chunks; probe durations
5. Build public/cinema/cinema.json manifest
Daemonized; logs to /home/z/cinema-audio.log"""
import os, sys, json, subprocess, asyncio, re, time

PROJECT = "/home/z/my-project"
CIN = f"{PROJECT}/public/cinema"
NARR = f"{PROJECT}/scripts/cinema_narration.json"
LOG = "/home/z/cinema-audio.log"
TMP = "/home/z/cinema-tmp"

RATE = {"hi": "-10%", "en": "-8%"}          # slower = storytelling
VOICE = {"hi": "hi-IN-MadhurNeural", "en": "en-IN-PrabhatNeural"}
TANPURA_LEVEL = 0.16                          # bed volume under narration

def log(m):
    with open(LOG, "a") as f:
        f.write(f"[{time.strftime('%H:%M:%S')}] {m}\n")

def daemonize():
    if os.fork() > 0: sys.exit(0)
    os.setsid()
    if os.fork() > 0: sys.exit(0)
    with open(LOG, "ab", 0) as f:
        os.dup2(f.fileno(), 1); os.dup2(f.fileno(), 2)

# ---------- 1. Tanpura drone (numpy) ----------
def synth_tanpura(path, seconds=100.0, sr=22050):
    import numpy as np
    # Tanpura: strings pa(low) - sa - sa - sa(low), plucked cyclically.
    # Here: gentle E-major-ish drone on E3 (164.81 Hz) + B3 (246.94)
    strings = [123.47, 164.81, 164.81, 82.41]   # B2, E3, E3, E2
    n = int(sr * seconds)
    out = np.zeros(n, dtype=np.float64)
    pluck_period = 1.35                          # seconds between plucks
    harmonics = [(1, 1.0), (2, 0.42), (3, 0.23), (4, 0.12), (5, 0.07), (6, 0.04)]
    for k in range(int(seconds / pluck_period) + 1):
        t0 = k * pluck_period
        start = int(t0 * sr)
        f = strings[k % 4]
        # slight detune shimmer
        rng_detune = 1.0 + (np.random.random() - 0.5) * 0.003
        dur = min(3.2, seconds - t0)
        m = int(dur * sr)
        if m <= 0 or start >= n: break
        t = np.arange(m) / sr
        decay = np.exp(-t * 1.45)
        tone = np.zeros(m)
        for h, amp in harmonics:
            tone += amp * np.sin(2 * np.pi * f * rng_detune * h * t)
        # soft attack
        atk = int(0.012 * sr)
        if atk > 0: tone[:atk] *= np.linspace(0, 1, atk)
        seg = tone * decay * 0.16
        end = min(start + m, n)
        out[start:end] += seg[: end - start]
    # gentle lowpass + normalize
    try:
        from scipy.signal import butter, lfilter
        b, a = butter(2, 1800 / (sr / 2), btype="low")
        out = lfilter(b, a, out)
    except Exception:
        pass
    peak = np.max(np.abs(out)) or 1.0
    out = out / peak * 0.9
    import wave
    with wave.open(path, "w") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((out * 32767).astype(np.int16).tobytes())

# ---------- 2. edge-tts ----------
async def tts_one(text, voice, rate, mp3_out, srt_out):
    import edge_tts
    com = edge_tts.Communicate(text, voice, rate=rate)
    await com.save(mp3_out)
    # word-boundary subtitles need streaming; re-run and capture
    com2 = edge_tts.Communicate(text, voice, rate=rate)
    words = []
    async for chunk in com2.stream():
        if chunk["type"] == "WordBoundary":
            words.append((chunk["offset"] / 1e7, chunk["duration"] / 1e7, chunk["text"]))
    with open(srt_out, "w") as f:
        for i, (st, du, tx) in enumerate(words, 1):
            f.write(f"{i}\n{fmt_t(st)} --> {fmt_t(st+du)}\n{tx}\n\n")
    return words

def fmt_t(sec):
    h = int(sec // 3600); m = int((sec % 3600) // 60); s = sec % 60
    return f"{h:02d}:{m:02d}:{s:06.3f}".replace(".", ",")

def probe_dur(path):
    r = subprocess.run(["ffprobe", "-v", "quiet", "-show_entries", "format=duration",
                        "-of", "csv=p=0", path], capture_output=True, text=True)
    return float(r.stdout.strip())

# ---------- 3. captions from word timings ----------
def build_captions(words):
    caps, cur, start_t = [], [], None
    for st, du, tx in words:
        if start_t is None: start_t = st
        cur.append(tx)
        end = st + du
        joined = " ".join(cur)
        # break on 7+ words, 46+ chars, or long pause handled by next word gap
        if len(cur) >= 6 or len(joined) >= 44:
            caps.append({"t": round(start_t, 2), "text": joined})
            cur, start_t = [], None
    if cur:
        caps.append({"t": round(start_t, 2), "text": " ".join(cur)})
    return caps

# ---------- main ----------
def main():
    os.makedirs(TMP, exist_ok=True)
    narr = json.load(open(NARR, encoding="utf-8"))
    tan = f"{TMP}/tanpura.wav"
    if not os.path.exists(tan):
        log("synthesizing tanpura drone...")
        synth_tanpura(tan)
        log(f"tanpura ready {os.path.getsize(tan)//1024}KB")

    manifest = {"version": 2, "stories": []}
    total_scenes = sum(len(s["scenes"]) for s in narr.values())
    done = 0
    for story_id, story in narr.items():
        sdir = f"{CIN}/{story_id}"
        os.makedirs(sdir, exist_ok=True)
        scenes_out = []
        for i, sc in enumerate(story["scenes"], 1):
            scene = {"image": f"/cinema/{story_id}/s{i}.jpg", "ken": sc.get("ken", "in"),
                     "captions_hi": [], "captions_en": []}
            for lang in ("hi", "en"):
                adir = f"{CIN}/audio/{story_id}/{lang}"
                os.makedirs(adir, exist_ok=True)
                mp3 = f"{adir}/s{i}.mp3"
                srt = f"{TMP}/{story_id}-{lang}-s{i}.srt"
                raw = f"{TMP}/{story_id}-{lang}-s{i}-raw.mp3"
                if not (os.path.exists(mp3) and os.path.getsize(mp3) > 5000):
                    words = asyncio.run(tts_one(sc[lang], VOICE[lang], RATE[lang], raw, srt))
                    dur = probe_dur(raw)
                    fade_out = max(0.5, dur - 1.2)
                    # mix narration + tanpura bed, fade bed in/out
                    subprocess.run(["ffmpeg", "-y", "-i", raw, "-stream_loop", "-1", "-i", tan,
                                    "-filter_complex",
                                    f"[1:a]volume={TANPURA_LEVEL},afade=t=in:d=2,afade=t=out:st={fade_out:.2f}:d=1.2[bed];"
                                    f"[0:a][bed]amix=inputs=2:duration=first:normalize=0[out]",
                                    "-map", "[out]", "-ar", "44100", "-b:a", "56k", mp3],
                                   capture_output=True, timeout=120)
                else:
                    # regenerate captions if missing
                    if not os.path.exists(srt):
                        words = asyncio.run(tts_one(sc[lang], VOICE[lang], RATE[lang], raw, srt))
                    words = None
                if os.path.exists(srt):
                    scene[f"captions_{lang}"] = parse_srt(srt)
                scene[f"dur_{lang}"] = round(probe_dur(mp3), 2)
                scene[f"audio_{lang}"] = f"/cinema/audio/{story_id}/{lang}/s{i}.mp3"
            done += 1
            log(f"[{done}/{total_scenes}] {story_id} s{i} ok hi={scene['dur_hi']}s en={scene['dur_en']}s caps={len(scene['captions_hi'])}")
            scenes_out.append(scene)
        manifest["stories"].append({
            "id": story_id,
            "title_hi": story["title_hi"], "title_en": story["title_en"],
            "tagline_hi": story["tagline_hi"], "tagline_en": story["tagline_en"],
            "chapter": story["chapter"], "verse_ids": story["verse_ids"],
            "cover": scenes_out[3]["image"] if story_id == "arjuna-vishada" else scenes_out[2]["image"],
            "scenes": scenes_out,
        })
    out = f"{CIN}/cinema.json"
    json.dump(manifest, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    log(f"=== MANIFEST WRITTEN: {out} ({os.path.getsize(out)//1024}KB, {len(manifest['stories'])} stories) ===")

def parse_srt(path):
    txt = open(path, encoding="utf-8").read().strip().split("\n\n")
    words = []
    for block in txt:
        lines = block.strip().split("\n")
        if len(lines) >= 3:
            m = re.match(r"(\d+):(\d+):(\d+),(\d+) --> ", lines[1])
            if m:
                st = int(m[1]) * 3600 + int(m[2]) * 60 + int(m[3]) + int(m[4]) / 1000
                words.append((st, 0.3, lines[2].strip()))
    return build_captions(words)

if __name__ == "__main__":
    daemonize()
    log("=== cinema audio pipeline started ===")
    try:
        main()
    except Exception as e:
        import traceback
        log(f"FATAL: {e}\n{traceback.format_exc()}")
    log("=== cinema audio pipeline finished ===")
