---
name: skill-quality
description: Use when you create a skill, rewrite one, or change its rules, description or examples, and before you call that skill done. Not for a typo, a link or a format fix that leaves every rule as it was. Use it with skill-creator, which runs the evals.
---

# Skill quality

The bar every skill must meet, and the proof it needs. skill-creator gives the eval mechanics; this file gives what "good" means and when to stop.

## When it pays / when not

- Run it for a new skill, a rewrite, or a change to a rule, a gate, the description or an example.
- Do not run it for a change that leaves every rule the same (a typo, a broken link, formatting). Make that change and stop. Gate: no eval case was written or changed.

## The bar (8 points)

1. **Description = triggers only.** It starts "Use when", names situations, and does not list the steps. An agent that reads a step list in the description follows it and skips the body. An opt-in skill keeps "only when the user asks".
2. **When it pays / when not.** A section that names when the skill is worth running and when it is not.
3. **Gates.** Each step ends with a pass/fail check that is visible in the output or the tool calls. Test each gate: could a second agent, reading only the output and the tool calls, say pass or fail without judgment? "Be careful" and "looks right" fail that test; "the file has a new line under X" passes.
4. **Output contract.** The parts of the output, in order. For a format skill, add one worked example in a different domain from any test case.
5. **Test record.** Eval cases and their results, with and without the skill, kept in `evals/`.
6. **Portable.** No names, people, paths or scripts that exist in one place only, unless the skill gives a fallback.
7. **Lean.** Rules, not tone words (adjectives that set a mood but give no check). No copy of the user's preferences. No quoted user phrases: state the rule in general words, or tests pass by matching the string.
8. **Medium.** A step that runs the same commands every time and decides nothing is a call to a script kept with the skill, not prose. A step that reads evidence or makes a choice (for example, which option to keep, or whether a result is good enough) stays prose, even when it uses a tool. List each step that fails.

## Steps

1. **Write the cases first.** 3–6 cases, one folder each: `evals/<case>/prompt.md` (a settings block between `---` lines with `allowed_tools: [...]`, then the user's prompt), `evals/<case>/case.yaml` (`schema_version: "1.1"`, `name:` = folder name, `expected_outcome: |`), and `evals/<case>/graders/01-<words>.md` (a block `type: llm`, `focus: trace`, `weight: 1` between `---` lines, then one checkable statement). More detail: skill-creator `references/schemas.md`, "Test cases", if you have it. Each case tempts one failure. Include one case where the skill must not run. For a rule the agent may skip under pressure, add a case with time, sunk-cost or authority pressure. Write prompts in plain words, not as a slash command. Gate: the case folders exist before the skill text changes.
2. **Baseline.** Run the cases with and without the current skill (`claude plugin eval .` gives both arms). A case or grader that the no-skill arm passes in every run tests nothing: rewrite it once, else remove it. Gate: in the result file, each kept grader fails at least once in the no-skill arm.
3. **Write the skill to the bar.** Fix what the baseline shows, in the form that fits the failure: a rule plus an excuse table for rules skipped under pressure; an output contract and an example for output with the wrong shape; a required slot for a missing part. Gate: the reply lists the 8 points, each with pass or fail and the line of the skill that shows it.
4. **Conflict read.** Make one pass through the file that looks only for two rules that cannot both hold (one step says "ask first", another says "act without asking"). Keep one rule and make every place say it. Gate: you can name each pair you checked, or "none found".
5. **Re-run.** Run the same cases on the new skill. Keep a change only if the with-skill score rises, no case drops below the old skill (for a new skill: below no skill), and no grader scores lower with the skill than without it; read the with-skill trace of any such grader. Take the numbers from the result files, not from memory or an agent's summary. Gate: the reply quotes old, new and no-skill scores from the result file.
6. **Fresh review.** An agent that did not write the skill scores it on the 8 points and lists rule conflicts and tests that do not tempt their failure. The skill author does not change the tests after this review without saying so. Gate: the review is saved beside the skill.

## Stop rule

Done = the with-skill score beats no skill and, when there is an old version, the old skill, and the fresh review finds no rule conflict. A review always finds something; do not chase zero findings. Stop after 2 fix rounds and ask the user, with the remaining items and their cost.

## Until the cases have run

If you cannot run the evals here, write the cases anyway. The reply then states that the skill is untested and names the with-skill and no-skill run as the check still to do. Never say a skill works without that run.

## Output contract

The reply, in this order:
1. What changed in the skill (one line per change).
2. Cases written (one line each: the failure it tempts).
3. Scores: old skill, new skill, no skill, from the result file; or "Not tested yet" with the command to run.
4. Rule conflicts checked, and the fresh-review result; "not run" only when no second agent is available here, with that reason.

## Eval limits (when your eval runner has no sandbox, as in a cloud session)

- No shell in eval runs without a sandbox: never grant Bash in a case; grade the agent's stated plan instead.
- Write and Edit need `--allow-tools Write,Edit`; input files need `--scaffold`.
- Run evals in the foreground; a run stopped mid-way loses its results.
- 3 runs per case is noisy: treat a change under 0.15 as no change.