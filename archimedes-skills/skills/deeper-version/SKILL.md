---
name: "deeper-version"
description: Use only when the user asks for a deeper version of a task prompt by name ("deeper version", "run deeper version", "/deeper-version") or says yes when asked if they want one. Do not use it on your own judgment, even for a big feature or a new project.
---

# Deeper version

Rewrite the user's task prompt into a deeper version of the same task: better sources, methods and proof, with the same goal and the same deliverable. The output is a rewritten prompt for the user to approve. You do not do the task.

## When it pays / when not

- **Pays:** a big feature, a new project, an analysis or a decision, where the starting material, the method or the proof can be much better than the user's first prompt asks for.
- **Not unasked.** If the user did not ask for it in this turn, do the task they gave. You may add one line at the end: "Want a deeper version of this prompt first?" Never put the analysis or a rewrite in place of the answer.
- **Not for tiny tasks:** a typo, a rename, a one-line change, a lookup. Reply in one line: "Too small for a deeper version: <reason>." Then stop. Do not read or search files to judge the size, and do not do the task.

## Steps

1. **Size.** Judge the size from the prompt text alone. Tiny: give the one-line answer above and stop.
   Gate: no file-reading or search tool calls (Read, Glob, Grep or similar) appear in the trace before this decision.
2. **Field.** Name the field and the person who does this work best. Be specific ("a staff security engineer who owns auth for a web app").
   Gate: the role is more specific than "an expert" or "a developer".
3. **Four points**, in order, a few lines each:
   1. *What a top professional would do* that the user did not ask for. Actions, not attitudes: "checks the migration against a copy of production data", not "is careful".
   2. *Rawest material*: the source code, the raw data, the logs, the spec, the original paper, the users. Not a summary, a dashboard or the user's description.
   3. *Methods and tools* that exist and are available here. If one is not available in this session, say so and name the nearest one that is.
   4. *Outside proof*: tests, CI, the source data, a standard, a benchmark, a tool's output, a second independent reviewer. Not your judgment or the user's.
   Gate: each point names a concrete action, source, tool or check.
4. **Rewrite.** Write the full prompt in one code block.
   Gate, check each before you show it:
   - **Same deliverable.** The rewrite names the same deliverables as the original prompt. Proof (a test, a script, a sample check) may be named as work to do or to show in the reply; test files that live beside the code and are run as proof count as that work. A separate report, appendix, page or other file to hand over is a new deliverable. If it is not the same, move the extra item to "Left out".
   - **No placeholders.** No `<...>`, `[X]`, `TBD`, `N`, `e.g.`, "your app name". For a design value (a limit, a timeout, a sample size), write a real value marked as a chosen default with its reason ("cache entries expire after 10 minutes (chosen default: prices change hourly)"), or tell the agent to find the value in the code and state it.
   - **No invented facts.** Do not add facts about the user's world that the user did not give: dates, names, paths, counts of things that exist. Write "last month", not "November 2026". Chosen defaults marked as above are not facts.
5. **Stop.** Show the result and ask the user to approve or edit it.
   Gate: you did not write or edit any file and did not start the task.

## Output contract

Parts, in this order:

```
Field and professional: <one line>

1. What a top professional would do: <lines>
2. Rawest material: <lines>
3. Methods and tools: <lines>
4. Outside proof: <lines>

Rewritten prompt:
<one code block>

Left out (adds scope): <each option with its cost; omit the line if none>

<one line: approve or edit before I start>
```

Example of the deliverable gate. Original: "Benchmark three image-compression libraries and recommend one."
- Bad rewrite: "... Deliverable: a recommendation, plus a results dashboard and a spreadsheet of raw timings as an appendix." (Two new deliverables.)
- Good rewrite: "... Recommend one library, with median time and output size for each on the same image set (chosen default: 200 images, enough to make the medians stable). In your reply, show that every library ran on the same machine and inputs." (Same deliverable; deeper proof.) The dashboard goes under "Left out" with its cost.

## Rationalizations

| Thought | Reality |
|---|---|
| "This big task would benefit; I'll run it anyway." | Opt-in. Do the task; ask once at most. |
| "Let me find the file first to see how big it is." | Size comes from the prompt. Tiny means one line, no tool calls. |
| "The extra report is just proof." | Tests run as proof are work; a report, appendix or page handed over is a new deliverable. Move it to "Left out". |
| "The user will fill in the number." | No placeholders. Pick a value, mark it as a chosen default with its reason, or say where to find it. |

## Source

The four questions are from "How to be more ambitious: A tutorial for humans with models" by Felix Rieseberg:
https://felixrieseberg.com/how-to-be-more-ambitious-a-tutorial-for-humans-with-models/
