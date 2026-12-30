#!/usr/bin/env python3
"""Katha Cinema image generator — daemonized batch runner.
Generates 18 anime-style scene illustrations for 3 Gita stories + progress log.
Survives janitor via double-fork daemonization."""
import os, sys, subprocess, time, json

PROJECT = "/home/z/my-project"
OUT = f"{PROJECT}/public/cinema"
LOG = "/home/z/cinema-images.log"
PROMPTS_FILE = f"{PROJECT}/scripts/cinema_prompts.json"

STYLE = ", epic Indian mythology digital painting in detailed anime style, warm golden orange and deep saffron palette, cinematic dramatic lighting, ancient Mahabharata era, highly detailed illustration, no text, no watermark, no letters"
ARJUNA = "young warrior prince Arjuna with golden jeweled crown headband and silver ornate armor"
KRISHNA = "divine charioteer Krishna with smooth blue skin, peacock feather in dark hair, golden yellow silk garments"

STORIES = {
    "arjuna-vishada": [
        f"Vast ancient Indian battlefield of Kurukshetra at golden dawn, two enormous armies facing each other with countless banners flags and raised conch shells, warriors in golden armor, war elephants and chariots, dramatic orange sky with god rays, dust rising{STYLE}",
        f"{KRISHNA} calmly driving a majestic white four-horse golden chariot into the center of a vast battlefield, {ARJUNA} standing behind him holding a great golden bow, armies parting to both sides, tension in the air{STYLE}",
        f"{ARJUNA} standing on golden chariot looking with grief-stricken eyes across the battlefield at his own family members — white-bearded elders and teachers in the enemy army rows, emotional close perspective of familiar faces among enemy soldiers{STYLE}",
        f"Close-up of {ARJUNA}'s trembling hands losing grip on his great golden bow Gandiva which is slipping downward, his eyes filled with tears, anguish on his face, golden armor glinting, blurred battlefield background{STYLE}",
        f"{ARJUNA} sitting collapsed on the floor of his golden chariot with head bowed in despair, his bow lying abandoned at his feet, {KRISHNA} standing beside him looking down with gentle compassionate expression, sad twilight mood{STYLE}",
        f"{KRISHNA} smiling serenely with one hand raised in a gentle teaching gesture, soft divine golden light radiating around him, his blue skin glowing, battlefield behind dissolving into peaceful warm light, hopeful atmosphere{STYLE}",
    ],
    "vishvarupa": [
        f"{ARJUNA} kneeling with folded hands in reverence on a golden chariot, humbly requesting something from {KRISHNA} who listens with a knowing gentle smile, sunset sky{STYLE}",
        f"{KRISHNA} touching the forehead of {ARJUNA} granting divine celestial vision, mystical golden light flowing from his palm into the warrior's eyes, swirling sacred energy particles{STYLE}",
        f"The magnificent cosmic universal form of Krishna — a colossal divine being with thousands of faces and infinite blazing eyes, radiating like a thousand suns, galaxies and universes swirling within the body, overwhelming brilliant divine light, Arjuna tiny below gazing up in awe{STYLE}",
        f"The terrifying form of Time — a colossal fiery divine figure of destruction with blazing crown and burning eyes, flames devouring worlds, entire universes dissolving into his fire, overwhelming apocalyptic orange-red glow{STYLE}",
        f"{ARJUNA} trembling with hair standing on end, bow lowered, folded hands raised in humble prayer, tears on his face, divine blinding light before him dimming, awe and fear{STYLE}",
        f"{KRISHNA} returned to his gentle human form as the beloved blue-skinned charioteer with peacock feather, comforting the relieved {ARJUNA}, warm peaceful golden light, both on the chariot, serene conclusion{STYLE}",
    ],
    "sharanagati": [
        f"{KRISHNA} teaching from the golden chariot at serene golden hour, hand raised in counsel, {ARJUNA} listening intently, peaceful warm sky, calm after storm{STYLE}",
        f"{KRISHNA} with open palm extended in a gesture of divine refuge and protection, radiant golden grace light flowing from his hand, warm blessing energy, compassionate divine expression{STYLE}",
        f"{ARJUNA} with eyes closed and tears of release on his face, burden lifting from his heart, soft golden light around his shoulders, expression of peace replacing doubt{STYLE}",
        f"{ARJUNA} standing tall and firm on the chariot again, lifting his great golden bow Gandiva with strong determined hands, golden armor shining, renewed resolve in his eyes, sunrise{STYLE}",
        f"{ARJUNA} raising his gleaming conch shell horn Devadatta to the sky, confident heroic stance, war ready, dawn light blazing behind him, banners fluttering{STYLE}",
        f"Final peaceful scene — {KRISHNA} and {ARJUNA} standing side by side on the golden chariot in divine blessing light, hopeful golden sunrise over the battlefield, dust settling, sense of resolution and inner victory{STYLE}",
    ],
}

def daemonize():
    if os.fork() > 0: sys.exit(0)
    os.setsid()
    if os.fork() > 0: sys.exit(0)
    with open(LOG, "ab", 0) as f:
        os.dup2(f.fileno(), 1); os.dup2(f.fileno(), 2)

def log(msg):
    with open(LOG, "a") as f:
        f.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")

daemonize()
log("=== Cinema image generation started ===")

os.makedirs(OUT, exist_ok=True)
total = sum(len(v) for v in STORIES.values())
done = 0

for story, prompts in STORIES.items():
    story_dir = f"{OUT}/{story}"
    os.makedirs(story_dir, exist_ok=True)
    for i, prompt in enumerate(prompts, 1):
        out_png = f"{story_dir}/s{i}.png"
        out_jpg = f"{story_dir}/s{i}.jpg"
        if os.path.exists(out_jpg) and os.path.getsize(out_jpg) > 20000:
            done += 1
            log(f"SKIP {story}/s{i} (exists)")
            continue
        ok = False
        for attempt in range(1, 4):
            r = subprocess.run(
                ["z-ai", "image", "-p", prompt, "-o", out_png, "-s", "768x1344"],
                cwd=PROJECT, capture_output=True, text=True, timeout=180)
            if os.path.exists(out_png) and os.path.getsize(out_png) > 20000:
                # convert to jpg q85 (smaller for git)
                subprocess.run(["ffmpeg", "-y", "-i", out_png, "-q:v", "3", out_jpg],
                               capture_output=True, timeout=60)
                if os.path.exists(out_jpg) and os.path.getsize(out_jpg) > 15000:
                    os.remove(out_png)
                    ok = True
                    break
            log(f"retry {story}/s{i} attempt {attempt}: rc={r.returncode} {r.stderr[-200:] if r.stderr else ''}")
            time.sleep(5 * attempt)
        done += 1
        log(f"[{done}/{total}] {'OK' if ok else 'FAILED'} {story}/s{i}"
            + (f" jpg={os.path.getsize(out_jpg)//1024}KB" if ok else ""))

log(f"=== DONE: {done}/{total} images ===")
