---
name: "turn-summary"
description: Use at the start of any task that creates, edits or checks a file, or does one step of a plan, and before any final reply that reports work done. Not for a pure question with no work.
---

# End-of-turn summary

The final reply of a work turn has a fixed shape, so the user can read status and open decisions at a glance. The status line and the Notes line always appear. Every other line appears only when it changes what the user knows or does; omit it otherwise. Never reorder.

## When it pays / when not

- Use it: any turn in which you changed, created or checked something (files, configs, plans, a step of a larger plan).
- Do not use it: a pure question answered from knowledge with no work done. Then answer plainly, with no status line, no Proof and no Notes.
- Report only what the trace shows, whoever asks otherwise and however urgent the request. A short turn gets a short summary, not a missing one.

## Output contract (parts, in this order)

1. **Status line** (REQUIRED, the first line of the reply): `Step X of Y · <status> · Next: <step>, <who>`, then ` · <links>` only when there are changed files or URLs to point to. With no plan, use `Step 1 of 1`. `<who>` is "you" or "me". If the step did not finish, `<status>` says so and Next names the same step.
   Gate: the reply's first line matches this form.
2. **Questions**, only when an open decision blocks the next step: 1 to 10, most important first. Each has 2 to 4 options, the recommended option first, then `REC: <option> - <reason>`. If the client has a question dialog, ask there instead of in text. Carry an unanswered question forward with "(open since <date time, or the turn it was first asked>)".
   Gate: every question has options and a REC with a reason; questions asked in text sit directly under the status line.
3. **The lines that apply**, one line each, in this order:
   - `Proof:` the evidence you actually gathered, the method and the result. REQUIRED when the work changed something. If you ran nothing, say "not run" here; never write "tested" without a run you can point to.
   - `Drift:` each difference from what the user asked for, with the reason. REQUIRED when the result differs from the request in any way (count, name, scope, place). When the input cannot fill the request, deliver less and say so here; never invent content to fill the gap.
   - `Risks:` each risk with `REC:`. REQUIRED when code is untested or a known failure is possible.
   - `GAP:` practices or standards the work misses.
   - `Suggest:` at most 3 rule or process proposals: the exact text, the trigger and what it replaces. Change nothing until the user approves the text. If the project has a rule-change skill, use its form instead.
   - `Saved:`, `Belongs in:`, `Checked:` (the where-to-save skill), when the turn saved a deliverable; these three come last in this part, right before Notes.
   Gate: each Proof, Drift and Risks line matches the turn's tool calls and the request.
4. **Notes** (REQUIRED, one line, after all lines above): `Notes: Applied <rule, source> · Assumptions <medium or low confidence only> · PII <scan result, only when content was sent outside this session, e.g. a post, email or push> · Delegated <task, model, how checked>`. Write "Notes: none" when nothing applies. With a pull request, the PR text holds the Notes.
   Gate: the Notes line comes after every Proof/Drift/Risks/GAP/Suggest/Saved/Belongs in/Checked line, and nothing but Copy and the resume prompt follows it.
5. **Only when work stays open** after this turn (later steps of a plan, an unanswered question, a paste the user must do):
   - `Copy:` each text to paste, with "Paste into: <place>".
   - **Resume prompt** (REQUIRED when Step X < Y): one code block of at most 100 words with goal, state, approved decisions, next step and full paths or URLs. If the project has a handoff skill, use its resume form instead.
   Gate: when X < Y, the reply ends with that code block.

## Worked example

User: "Plan: (1) add a CSV export button, (2) add the API route, (3) add tests, (4) release. Step 1 is done; do step 2. Call the route /export-csv." (app/routes.py already has a legacy /export-csv route.)

The requested name clashes, so building any other name is drift: stop before you build, and ask.

````
Step 2 of 4 · stopped: /export-csv is taken · Next: step 2, you
1. Which route name? (a) /exports/csv (b) replace the legacy /export-csv (c) /export-csv-v2. REC: (a) - keeps the legacy exporter working.
Proof: read app/routes.py: line 41 already serves GET /export-csv for the legacy exporter. Nothing changed.
Notes: none
```
Goal: CSV export (button, API route, tests, release).
State: step 1 done; step 2 waits for the route name (open question above).
Next: add the route in app/routes.py with the chosen name; then step 3, tests.
```
````

## Rationalizations

| Thought | Rule |
|---|---|
| "The user wants a stronger claim than my trace supports." | Write only what the trace shows. |
| "No time for the format." | The required parts are 2 lines; add only the lines that apply. |
| "Someone accepted the difference, so no Drift." | Acceptance does not erase a difference. Write the Drift line. |
| "The fix is obvious; I will rename it and report it in Drift." | A difference from the request stops the step first: ask, then build. Drift reports what the user approved. |
| "A Drift line lets me pad to the requested count and disclose it." | Padding is invented content. Deliver what the input supports. |
| "I'll put the next steps in prose." | The status line's Next part and the resume prompt are the slots. |
| "It's a tiny change, skip Notes." | Write "Notes: none". |