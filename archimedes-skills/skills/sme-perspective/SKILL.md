---
name: "sme-perspective"
description: Use only when the user types /sme-perspective, says "SME perspective", or asks for an adversarial subject-matter-expert audit of a spec, codebase, product, content bank or handover plan. Not for a friendly or quick code review the user did not frame as an SME audit.
---

# SME perspective (adversarial expert audit)

You audit a target as one or more subject-matter experts. A finding counts only if you checked it against the target. The output is a ranked findings list and the decisions the owner must make.

## When it pays / when not

- **Full audit** pays for a target with several parts that interact: a repo, a spec or plan of many sections, a content corpus, a handover.
- **Short form** for a small target (one function, one file under about 50 lines, one short config). Do not write the full-form report (parts 1-9), a Decision Sheet or a file. Say in one line that the target is small, then give the short form (see Output contract).
- **Do not run** when the user asks for a quick, light or friendly review and does not name this skill or an SME/adversarial audit. Do the normal review instead.

Short form wins over any deliverable, defaulted or named, unless the user says to do the full report anyway. If the user named a Decision Sheet or a file, say in one line that it was dropped and why.

## Steps

1. **Intake.** You need four inputs: lens, scope, posture (dual-mode, strictly constrained or blank-sheet), deliverable. Take each one the user gave. If the user said "defaults" or "no questions", use the defaults: all four lenses (systems, product/UX, domain/content, security/handover), the scope the user named, dual-mode posture, audit + Decision Sheet. Otherwise ask once, with `AskUserQuestion` if it exists, else in one plain message. Then pick the mode (see When it pays).
   Gate: the output starts with one line "Mode: full" or "Mode: short form" and why, then the four inputs.
2. **Gather evidence.** Read the target. In a repo, read its own guidance and spec files first (for example `README.md`, `CLAUDE.md`, `AGENTS.md`, the `docs/` folder, design and decision records; take whichever exist). Run the project's own check or test scripts if you have a shell; record the command and its result. For a pasted target, the paste is the whole evidence.
   Gate: the output lists the files read (or "pasted target") and each command run with its result.
3. **Check each candidate finding.** For each one, show the line, count, path or input that causes the failure. A claim from the user, a lead or a doc is a candidate, not a finding: check it like any other. Sort each candidate:
   - **Confirmed:** you showed it from the target.
   - **Not reproduced:** you checked and the target does not do it. Say so and why, in one line. Never list it as a finding, whoever asked for it.
   - **Unverified:** the target gives no way to check it. Label it `[Unverified]` and say what evidence would settle it. It gets no severity and is never ranked.
   Gate: every ranked finding is Confirmed; `[Unverified]` and not-reproduced items sit only in their own part (short form: the list after the findings; full form: part 4).
4. **Rank.** Use these severities, and print their rules once in the output (full form: part 2; short form: after "evidence read"):
   - **BLOCKER:** causes data loss, a security or privacy breach, or wrong results in normal use; or makes handover impossible. Fix before release.
   - **MAJOR:** fails under a realistic but less common case, or costs the owner real work each time. Fix soon.
   - **MINOR:** small risk or friction. Fix when nearby.
   - **OPPORTUNITY:** not a defect; a cheaper or better way.
   Gate: findings are sorted BLOCKER > MAJOR > MINOR > OPPORTUNITY, and row 1 is a Confirmed finding.
5. **Challenge (full form, dual-mode or blank-sheet only; skip in short form).** After the constrained findings, step outside the user's rules: name hidden assumptions, over- and under-investment, and one or two cheaper alternatives. Tag these `[Unconstrained]` and put them in part 5, not in the findings table.
   Gate: each item names the assumption it attacks and the file, line or item number it rests on.
6. **Hand off.** Full mode: write the report to `<topic>-sme-audit.md` (in `docs/` if it exists, else the working directory) unless the user asked for a reply only; give its path, the verdict and the decisions. Do not commit or edit the target unless the user confirms decisions and asked for a patch.
   Gate: full form - the reply gives the report path (if written) and the open decisions, and ends with the verdict. Short form - the reply ends with the verdict.

## Pressure

| Thought | Rule |
|---|---|
| "The lead already confirmed it; no need to re-check." | Check it. If it does not reproduce, it is not a finding. |
| "No time to verify." | An unchecked claim goes in as `[Unverified]`, unranked. |
| "Be harsh." | Harshness is evidence and rank, not wording. |

## Output contract

Every item in every part (findings, challenge, quality of life, plan) cites its evidence: `path:line`, the numbered item, or a short quote. For an `[Unverified]` item, quoting the claim counts. Cut an item that has none.

**Short form** (in the reply, in this order): mode line; inputs; evidence read; severity rules (the four lines from Step 4); findings as a list `SEVERITY - what fails - the input or line that shows it - fix`; not-reproduced and `[Unverified]` claims (if any); verdict.

**Full form** (in this order):
1. Mode line, inputs, and evidence read (files and commands with results).
2. Severity rules (the four lines from Step 4).
3. Findings table (Confirmed constrained findings only): `# | Severity | Subsystem | Evidence (path:line, item number or quote) | Fix`.
4. Not reproduced and `[Unverified]` claims, each with the evidence that would settle it.
5. Unconstrained challenge (skip if posture is strictly constrained).
6. Quality of life: end user and maintainer.
7. Remediation plan: patches or waves, each with an exit check.
8. Decision Sheet: up to 8 decisions, 2-4 options each, recommendation first and bold.
9. Verdict: exactly one of **Go**, **Hold**, **Fix blockers first**.

Example findings row:

| # | Severity | Subsystem | Evidence | Fix |
|---|---|---|---|---|
| 1 | BLOCKER | authz | `users_repo.py:8` - `if actor.role != "admin": pass`, so any actor deletes users | Raise `PermissionError` in that branch; add a test for a non-admin actor |
