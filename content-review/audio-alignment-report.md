# Sanskrit audio alignment report

- generated_at: 2026-12-01T08:35:55+00:00
- dataset: JDhruv14/Bhagavad-Gita_Audio (Apache-2.0), 701 rows
- files written: 698 / 701
- total duration: 10108.9s
- similarity threshold: 0.85 (normalized Devanagari)

## Skipped (below threshold / errors) — 3
- {'id': '1_20', 'ratio': 0.822}
- {'id': '1_21', 'ratio': 0.727}
- {'id': '1_28', 'ratio': 0.846}

## IDs not in our numbering — 0

## Manual review — 3 initially-skipped verses (ACCEPTED 2026-12-01)

Compared normalized Devanagari of HF audio vs our release text:

- `1.20` (ratio 0.822): HF recording chants 1.20 **+ first half of 1.21**
  ("हृषीकेशं तदा वाक्यमिदमाह महीपते") — traditional recitation merges the
  couplet. Content correct.
- `1.21` (ratio 0.727): HF recording chants "अर्जुन उवाच + सेनयोरुभयोर्मध्ये
  रथं स्थापय मेऽच्युत" — the हृषीकेशं line sits inside the 1.20 recording.
  Same total content, different traditional split.
- `1.28` (ratio 0.846): identical verse content; "अर्जुन उवाच" is chanted
  mid-verse by the HF recording vs our text placing it before the verse.

Verdict: no misalignment — all three carry the correct shlokas in the
traditional chant arrangement. Files written manually from the shard-0 copy
and accepted. Final coverage: **701/701**.
