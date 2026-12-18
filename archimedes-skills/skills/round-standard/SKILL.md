---
name: "round-standard"
description: Use when writing, changing or reviewing a gov-device test round (go.md, round steps, results intake) for any app.
---

# Round standard (every app)

Approved word for word by the Administrator, 2026-12-18 (items 1-7: "Approve, test then build (Recommended)"; the 2 added sentences: "Yes, add both (Recommended)"); tested 3+3 blind (with: 8.3/10 average, without: 1.3/10). The kit round skill and the kit gate `scripts/check_round.py` carry the same text in repos; this copy binds sessions with no repo. An app may record an exception in its round PROJECT.md (Ion: no results-copy prompt).

1. Ease first. A round asks the Administrator for at most: 1 paste in (the script), sign-ins, and 1 paste out (the results block). On a second machine (for example the test VM): at most 1 admin block on the PC and 1 line on that machine. Anything the app can do itself, it does.
2. Round mode. The app has a round mode: it runs the round's runs back to back, makes each test condition itself (stop partway, resume, run again in the same window, label on/off), pauses only for a sign-in or a choice that only a person can make, and at the end prints 1 results block (counts and times only) to copy into the e-mail.
3. Charter. go.md opens with: Goal (1 sentence); "What changed since the last round" (each change and where it shows on screen); and a test table: finding -> fix -> how round mode proves it -> pass value. Each open FAIL from the last intake is in the table, as tested or as "not tested this round: <reason>". A row that only notes a line "if it shows" is "observe only" and proves nothing.
4. No watching. Each wait ends on a line that the app prints (CI proves the text exists) or on a clock time. Never "watch for", never a progress-bar text. Each quoted screen line or workbook row names its source (file:line in the app); a line that the app does not print yet is added to the app in the same PR, never invented in go.md. No placeholders.
5. Minimum work. Each run proves at least 1 new item. A repeat run is only a timing baseline (same target and settings), and go.md says so. Timing results compare with the earlier rounds' table and state the noise band; 1 run never proves "faster". A round takes at most 30 minutes of the Administrator's attention. Time estimates come from the measured times of earlier rounds on the same target, never a guess.
6. Intake (1 report, same session). Trend table against all earlier rounds; a verdict for each test row (RUN PROVED / FAIL / NOT TESTED) with confidence; root cause or "not proven" plus the next measurement; the changes made (commit and what the Administrator will see); a draft charter for the next round. The intake is not done until each FAIL has a fix, a measurement or a decision request.
7. Stop rule. If the same step fails 2 times, the round stops and the e-mail names only the Part and step.
