#!/usr/bin/env python3
"""Fix-up: regenerate WordBoundary SRTs + rebuild cinema.json (mp3s already exist)."""
import os, sys, json, subprocess, asyncio, re, time

PROJECT = "/home/z/my-project"
CIN = f"{PROJECT}/public/cinema"
NARR = f"{PROJECT}/scripts/cinema_narration.json"
LOG = "/home/z/cinema-audio.log"
TMP = "/home/z/cinema-tmp"

RATE = {"hi": "-10%", "en": "-8%"}
VOICE = {"hi": "hi-IN-MadhurNeural", "en": "en-IN-PrabhatNeural"}

def log(m):
    with open(LOG, "a") as f:
        f.write(f"[{time.strftime('%H:%M:%S')}] {m}\n")

def daemonize():
    if os.fork() > 0: sys.exit(0)
    os.setsid()
    if os.fork() > 0: sys.exit(0)
    with open(LOG, "ab", 0) as f:
        os.dup2(f.fileno(), 1); os.dup2(f.fileno(), 2)

async def gen_srt(text, voice, rate, srt_out):
    import edge_tts
    com = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary")
    words = []
    async for chunk in com.stream():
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

def build_captions(words):
    caps, cur, start_t = [], [], None
    for st, du, tx in words:
        if start_t is None: start_t = st
        cur.append(tx)
        joined = " ".join(cur)
        if len(cur) >= 6 or len(joined) >= 44:
            caps.append({"t": round(start_t, 2), "text": joined})
            cur, start_t = [], None
    if cur:
        caps.append({"t": round(start_t, 2), "text": " ".join(cur)})
    return caps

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

def main():
    narr = json.load(open(NARR, encoding="utf-8"))
    manifest = {"version": 2, "stories": []}
    for story_id, story in narr.items():
        scenes_out = []
        for i, sc in enumerate(story["scenes"], 1):
            scene = {"image": f"/cinema/{story_id}/s{i}.jpg", "ken": sc.get("ken", "in"),
                     "captions_hi": [], "captions_en": []}
            for lang in ("hi", "en"):
                mp3 = f"{CIN}/audio/{story_id}/{lang}/s{i}.mp3"
                srt = f"{TMP}/{story_id}-{lang}-s{i}.srt"
                if not os.path.exists(mp3):
                    log(f"MISSING mp3 {mp3} — skip")
                    continue
                words = asyncio.run(gen_srt(sc[lang], VOICE[lang], RATE[lang], srt))
                scene[f"captions_{lang}"] = build_captions(words)
                scene[f"dur_{lang}"] = round(probe_dur(mp3), 2)
                scene[f"audio_{lang}"] = f"/cinema/audio/{story_id}/{lang}/s{i}.mp3"
            log(f"{story_id} s{i} caps hi={len(scene['captions_hi'])} en={len(scene['captions_en'])}")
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
    log(f"=== MANIFEST REBUILT: {out} ({os.path.getsize(out)//1024}KB) ===")

if __name__ == "__main__":
    daemonize()
    log("=== caption fixup started ===")
    try:
        main()
    except Exception as e:
        import traceback
        log(f"FATAL: {e}\n{traceback.format_exc()}")
    log("=== caption fixup finished ===")
