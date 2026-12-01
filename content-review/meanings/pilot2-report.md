# PILOT 2 report (auto-generated from pipeline state; Task 0c rule)

- manifest size: 50 verses (30 pilot-v1 + 20 new)
- v2 records present: 50/50
- v2 statuses: [["needs_review",50]]
- judge availability: JUDGE_* env unset in this environment — no record can pass fidelity (status needs_review, reason judge_unavailable). This is the spec's safe-failure path.

## Similarity gate (vs restricted translations — unchanged thresholds)
- pass (first attempt): 29
- pass after ONE blind paraphrase regeneration: 9
- flagged after regen (needs_review): 12

## Deterministic gates (v2 additions)
- anchor check: pass 18 / flagged 32
- Hindi vocabulary gate: pass 18 / flagged 32 (analysis-only, never shipped)

## Flag counts (verbatim from records)
- fidelity_hi:judge_unavailable: 50
- fidelity_en:judge_unavailable: 50
- judge_unavailable: 50
- similarity: 12
- anchor:समवेता:en: 1
- anchor:युयुत्सवः:en: 1
- nonword?पूछा,पांडव: 1
- nonword?बुढ़ापा,उलझता: 1
- anchor:शीतोष्णसुखदुःखदाः:hi: 1
- nonword?ठंडे,गर्म,इन्हें,झेलो,वंशज: 1
- anchor:जीर्णानि:en: 1
- anchor:गृह्णाति:en: 1
- anchor:देही:en: 1
- nonword?आदमी,उतारकर,पहनता: 1
- anchor:मा फलेषु कदाचन:hi: 1
- nonword?रहें: 1
- anchor:पुंसः:hi: 1
- anchor:स्मृतिविभ्रमः:hi: 1
- nonword?बिगड़ती,खराब: 1
- nonword?अंतकाल,पकड़े: 1
- anchor:मुक्तसंगः:hi: 1
- anchor:मुक्तसंगः:en: 1
- anchor:स्वधर्मो:hi: 1
- anchor:निधनं:hi: 1
- anchor:निधनं:en: 1
- nonword?खतरनाक: 1
- anchor:भारत:en: 1
- nonword?लोप: 1
- anchor:विनाशाय:en: 1
- nonword?सद्गुणवानों,बुराई: 1
- anchor:मत्तः:hi: 1
- anchor:परतरं:hi: 1
- anchor:परतरं:en: 1
- anchor:धनञ्जय:hi: 1
- anchor:मणिगणा:hi: 1
- nonword?जगत,मोती,धागे: 1
- anchor:अनन्याश्चिन्तयन्तो:hi: 1
- anchor:जनाः:en: 1
- anchor:नित्याभियुक्तानां:en: 1
- anchor:योगक्षेमं:hi: 1
- anchor:योगक्षेमं:en: 1
- nonword?उठाता: 1
- anchor:प्रयतात्मनः:hi: 1
- nonword?नमन,चढ़ाता: 1
- anchor:प्रवृत्तः:en: 1
- anchor:योधाः:en: 1
- nonword?वीर्य,बादल,चंद्रमा,महान: 1
- anchor:अद्वेष्टा:hi: 1
- anchor:करुण:hi: 1
- anchor:समदुःखसुखः:hi: 1
- nonword?नापसंद,मैत्री: 1
- nonword?दुनिया: 1
- anchor:क्षेत्रज्ञ:hi: 1
- anchor:मतं:hi: 1
- nonword?देवत्व: 1
- anchor:स्वाध्यायाभ्यसनं:hi: 1
- anchor:स्वाध्यायाभ्यसनं:en: 1
- nonword?नम्रता,ईमानदारी,मानसिक: 1
- anchor:शरणं:hi: 1
- anchor:शरणं:en: 1
- anchor:सर्वभावेन:hi: 1
- anchor:सर्वभावेन:en: 1
- anchor:मन्मना:hi: 1
- anchor:मन्मना:en: 1
- anchor:मद्भक्तो:hi: 1
- anchor:मद्याजी:hi: 1
- nonword?एकमात्र: 1
- anchor:मोहः:hi: 1
- nonword?आदेश,मानूँगा: 1
- nonword?ध्रुवा: 1
- anchor:स्रंसते:hi: 1
- anchor:परिदह्यते:hi: 1
- anchor:परिदह्यते:en: 1
- nonword?गांडीव,तलवार,जाएगी: 1
- anchor:धर्मसंमूढचेताः:en: 1
- anchor:पृच्छामि:hi: 1
- anchor:पृच्छामि:en: 1
- anchor:प्रपन्नम्:hi: 1
- anchor:प्रपन्नम्:en: 1
- nonword?बताओ: 1
- anchor:सङ्गं:hi: 1
- anchor:सङ्गं:en: 1
- anchor:समो भूत्वा:hi: 1
- nonword?असफलता,रखो: 1
- anchor:समाधिस्थस्य:hi: 1
- anchor:समाधिस्थस्य:en: 1
- anchor:भाषा:en: 1
- anchor:व्रजेत:hi: 1
- nonword?लालच: 1
- anchor:प्रज्ञा:hi: 1
- anchor:संयमी:en: 1
- nonword?कामों,निर्लिप्त,लालच: 1
- anchor:पापं:hi: 1
- nonword?झगड़ता: 1
- anchor:भावभावितः:en: 1
- anchor:हृषीकेश:hi: 1
- anchor:हृषीकेश:en: 1
- anchor:भीतानि:en: 1
- anchor:सिद्धसङ्घाः:hi: 1
- nonword?जगत,उत्साहित,झुकता,संघ: 1
- anchor:मौनी:hi: 1
- anchor:अनिकेतः:hi: 1
- nonword?बराबर: 1
- nonword?बताएं: 1
- anchor:वेदवित्:hi: 1
- nonword?शाखें: 1
- anchor:कार्याकार्यव्यवस्थितौ:hi: 1
- anchor:कार्याकार्यव्यवस्थितौ:en: 1
- anchor:ज्ञात्वा:hi: 1
- nonword?महाबलवान,सीखना: 1

## v1 vs v2 side-by-side (manifest compare_ids)
### 2.22
- v1: जैसे मनुष्य पुराने घरों को छोड़कर नए घर बनाता है, वैसे ही शरीर को छोड़कर आत्मा नए शरीर धारण करता है।
- v2: जैसे आदमी पुराने कपड़े उतारकर नए कपड़े पहनता है, वैसे ही आत्मा पुराने शरीर छोड़कर नए शरीर में जाता है।
- changed: yes; v1 status draft -> v2 status needs_review

### 9.22
- v1: जो लोग मुझे अकेले ही चिंतन करते हैं और मुझे भक्ति से पूजा करते हैं, उनकी नित्य रूप से चलती रहने वाली भक्ति का भलाई और सुरक्षा मैं स्वयं लेता हूँ।
- v2: जो लोग मुझे अकेले ही चिंता करते हैं और मेरी पूजा करते हैं, उनकी नित्य चिंता मैं खुद उठाता हूँ।
- changed: yes; v1 status draft -> v2 status needs_review

### 17.15
- v1: वह वाणी जो विचार न करे, सत्य हो और प्रिय हित करे, और अध्ययन-अभ्यास भी हो, वही तप माना जाता है।
- v2: शांत मन, नम्रता, ईमानदारी, संयम और शुद्ध हृदय को मानसिक तप कहा जाता है।
- changed: yes; v1 status draft -> v2 status needs_review

### 6.16
- v1: योगी न बहुत खाता है और न ही बिल्कुल नहीं खाता है। न तो ज्यादा सोने वाले को जागते हुए और न अर्जुन को।
- v2: योगी न बहुत खाता है और न ही पूरी तरह नहीं खाता। वह न ज्यादा सोता है और न ही जागते रहता।
- changed: yes; v1 status needs_review -> v2 status needs_review

### 11.40
- v1: नमस्कार तुम्हारे सामने, पीछे और सभी दिशाओं में। तुम अनंत शक्ति, अविचल शक्ति और सब कुछ जानने वाले हो।
- v2: तुम सब को पार करते हो, अनंत शक्ति और वीर्य वाले! तुम ही बादल, यम, अग्नि, वरुण, चंद्रमा, प्रजापति और महान पितामह हो।
- changed: yes; v1 status needs_review -> v2 status needs_review

### 3.9
- v1: यज्न के लिए किया गया कर्म अन्य कर्मों से बंधन नहीं बनाता। इसी लिए कर्म करो कौन्तेय, मुक्त होकर।
- v2: कर्म के बंधन से मुक्त होकर यज्ञ के लिए कर्म करो।
- changed: yes; v1 status needs_review -> v2 status needs_review

### 4.7
- v1: जब भी धर्म का गिरावट होती है, भारत, और अधर्म का उदय होता है, तब मैं अपना आत्मा उत्पन्न करता हूँ।
- v2: भारत, जब धर्म का लोप होता है और अधर्म का उदय होता है, तो मैं अपना आत्मा अवतरित करता हूँ।
- changed: yes; v1 status draft -> v2 status needs_review

## Notable v1 failures fixed by v2 grounding (observed in the compare set)
- 2.22: v1 rendered vasāṃsi as "पुराने घरों" (old houses) — the exact noun-form error the spec called out; v2 (Telang-grounded) renders it as "पुराने कपड़े" (old clothes), matching the Sanskrit concrete noun.
- 3.9: v1 ran long and failed fidelity in v1's own judge; v2 is a single concise sentence.
- 4.7: v1 verbose re-wording; v2 is tighter and closer to the PD reference simplification.

## Pending
- 0 verses not yet generated (LLM quota exhausted mid-run): 
- Resume with: GEN_CONCURRENCY=1 bun scripts/gen-meanings.ts --ids=<ids> --state=content-review/meanings/state-v2.json --force  (checkpoint-aware)

## Ship decision (per Task 4 spec)
- SHIP NOTHING. This report is release-data-neutral; all records are needs_review and await a human reviewer pass (tools/meaning-review.html) plus an independent judge family.
