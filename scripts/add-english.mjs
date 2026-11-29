/**
 * One-off helper: adds English example/action translations to the verse files.
 * Run: bun run scripts/add-english.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(root, "public", "data");

const EN = {
  "2.14": {
    example_en:
      "The disappointment of low exam marks or the joy of a new job — both change after some time. The feeling you have right now is not your whole life.",
    action_step_en:
      "Today, whenever an unpleasant feeling arises, take three slow breaths and tell yourself: “This too shall pass.”",
  },
  "2.22": {
    example_en:
      "When someone dear passes away, it feels like everything is over. Just as changing old clothes does not change the person, changing bodies does not end the soul — this view makes grief lighter.",
    action_step_en:
      "Write down one memory of them on paper, and next to it write one good thing they left behind.",
  },
  "2.47": {
    example_en:
      "A student prepares honestly for an exam but loses sleep night after night worrying about the result. Sleep and attention are in his control; the result is not. Focusing on the work lowers anxiety and improves performance.",
    action_step_en:
      "Choose one task for today and give it 25 uninterrupted minutes; leave the outcome for later.",
  },
  "2.62": {
    example_en:
      "Late-night scrolling begins with “just five minutes”, becomes the craving for “one more”, and turns into irritation when someone interrupts. This is the chain: attention → attachment → craving → anger.",
    action_step_en:
      "Today, notice one trigger (time, place, feeling) where attachment begins and postpone it by ten minutes.",
  },
  "2.63": {
    example_en:
      "In anger you send a bitter message to a friend; afterwards both memory and judgement stay clouded and the relationship breaks. The chain of anger has to be stopped at its first link.",
    action_step_en:
      "Today, at the first sign of anger (jaw tightening, faster breath), exhale for a count of six before you reply.",
  },
  "3.35": {
    example_en:
      "A student prepares for engineering because everyone else does, while his real inclination is writing. Success built on someone else’s track feels hollow; work done in line with your own nature lasts longer.",
    action_step_en:
      "Write for five minutes today: which work makes you lose track of time? Give it fifteen minutes tomorrow.",
  },
  "4.7": {
    example_en:
      "When it seems injustice is growing and one person has nothing, history still shows teachers, saints and ordinary people standing up for what is right. This verse points towards hope — light follows darkness.",
    action_step_en:
      "Today, talk to one trusted person about the small injustice you stayed silent about.",
  },
  "6.5": {
    example_en:
      "At the same moment the mind says “leave it today, do it tomorrow” and also “you can do it”. Both voices live inside you; the one you feed becomes your friend.",
    action_step_en:
      "Make one small promise to yourself today (a five-minute walk or study session) and keep it — this is how the mind slowly becomes an ally.",
  },
  "6.35": {
    example_en:
      "A student looks at his phone every ten minutes and blames himself. Krishna says — the mind is like this; not through blame but through daily practice and a little detachment does it come under control.",
    action_step_en:
      "While studying or working today, keep the phone in another room and set a ten-minute timer.",
  },
  "9.22": {
    example_en:
      "A mother stays awake all night worrying about her children’s future. Worry does not secure the future; faith and steady effort hold the one step in front of your eyes.",
    action_step_en:
      "Before sleeping tonight, write down one worry, close the paper, and say: “Just one step for today.”",
  },
  "11.32": {
    example_en:
      "When a person feels time slipping away, they either freeze or run a pointless race. This verse reminds us that time belongs to everyone — our work is to act within it, not out of fear of it.",
    action_step_en:
      "Choose the task you have been putting off and take the first ten-minute step today.",
  },
  "18.66": {
    example_en:
      "A person carries the whole weight of children’s mistakes, work pressure and his own failures alone. This verse says — you do not have to carry everything alone; accepting the shelter of a larger trust is also a kind of courage.",
    action_step_en:
      "Today, identify one burden that is not yours and resolve to put it down from within.",
  },
};

for (const file of ["ch02.json", "ch03.json", "ch04.json", "ch06.json", "ch09.json", "ch11.json", "ch18.json"]) {
  const path = join(dataDir, file);
  const json = JSON.parse(readFileSync(path, "utf8"));
  let changed = 0;
  for (const verse of json.verses) {
    const extra = EN[verse.id];
    if (!extra) continue;
    if (verse.example_en !== extra.example_en || verse.action_step_en !== extra.action_step_en) {
      verse.example_en = extra.example_en;
      verse.action_step_en = extra.action_step_en;
      changed += 1;
    }
  }
  if (changed > 0) {
    writeFileSync(path, `${JSON.stringify(json, null, 2)}\n`, "utf8");
  }
  console.log(`${file}: ${changed} verse(s) updated`);
}
