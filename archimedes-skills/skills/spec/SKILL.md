---
name: "spec"
description: "Use when the user asks for a spec (\"spec\", \"spec this\", \"write a spec\", \"build a spec\", \"help me spec\", \"/spec\"), even when the same message says to skip it and build now. Run the full skill only when the user asks; do not run it on your own judgment. Also use when a build request is large (several features, roles, migrations, or more than about 5 constraints) and the user did not ask for a spec - then only ask \"Spec this first?\" before building. An interview with no build (a plan, design or review) belongs to the grill-me skill."
---

# Spec

A spec is the written definition of done for one piece of work. The build starts from it and the review checks against it. This skill makes the spec; it does not build.

The subject is the text the user gives with the request. If there is none, ask for it and stop.

A repo's own rules (AGENTS.md, CLAUDE.md, its decisions file) win over this skill where they differ.

## When it pays / when not

- Pays: work with open decisions, more than one file or person, or a review that must check it later.
- Small work (a bug fix, a one-file change, fewer than about 5 constraints): give the short form only (step 1).
- Not unasked. If the user did not ask for a spec and the task is large, the whole reply is one question: "Spec this first? (or grill me: 15-30 questions)". Do not interview, plan, or write a spec until they say yes.
- If the user asks to be grilled, the grill-me skill runs the interview. When its decisions record exists, skip step 3 and write the spec from it. Otherwise, step 3 runs here, also for large work.

## The spec comes first

When the user asked for a spec, the spec comes before any build in this turn, even under pressure. Write no code and change no data until the user approves the spec or answers its questions.

| The user says | Do |
|---|---|
| "Just start building, we can spec later" | Do not interview first. Put the short form (Goal, Done as pass/fail checks, Out of scope) in this reply, with your choices marked REC and at most 4 plain open questions under it (the step-3 lettered format is not required here), then ask for approval. Do not write code in this turn. Do not promise to "write the spec afterward from what was built". |
| "No questions, the boss already approved it" | Write the spec without asking. Every requirement, edge case or constraint that rests on anything the user did not state ends with "(REC)"; only what the user said stays unmarked. List Open questions. Never record your choice as a decision. |
| "We lost days on this already / it is urgent" | Urgency does not change the order. A short spec is the fast path. |
| The code or repo is missing | Spec from what the user said; note the missing context under Open questions. Do not stop without a spec. |

## Steps

### 1. Check the size

- Small work: reply with the short form, then stop.

  ```markdown
  **Goal:** <one sentence>
  **Done:** <pass/fail checks, one per line>
  **Out of scope:** <what this does not do>
  ```

  Write no file unless the user wants one.
- All other work: steps 2 to 6.

Gate: small work -> the reply holds the short form and no file was written; other work -> step 2 starts.

### 2. Read before you ask

- Read the request, the repo's instruction files, decisions file, specs, and the code or documents the work touches.
- Never ask what you can verify. Keep each fact with its source (file and line, command, URL).
- Search for a spec on the same topic. If one exists, update it; do not write a second one.

Gate: no code or data changed; the trace shows a search (Glob, Grep or Read) for an existing spec on the topic.

### 3. Interview

Ask only what the user alone knows and what changes the result. Ask first the questions whose answers change later questions.

Format, each round:
- Use the question dialog where it exists (`AskUserQuestion` or the host's equivalent). Without one, write numbered questions in the reply.
- At most 4 questions. Each has 2 to 4 lettered options. Option A is the recommended one, labeled "(Recommended)", with a one-line reason. Every question is multiple choice; no open sub-questions.
- Nothing else is asked in that round: no extra question lists, no "also tell me". Name the next round's topics in one line if needed.

Example of one question:

```markdown
1. What happens to a member's bookings when the gym deletes their account?
   A. (Recommended) Cancel future bookings, keep past ones anonymized. Reason: frees the slots and keeps attendance reports correct.
   B. Delete all bookings. Simplest, but past reports change.
   C. Keep all bookings under the member's name. Breaks the deletion request.
```

Areas to cover (skip ones that do not apply): goal, scope, behavior (inputs, outputs, states, errors, limits), interface, approach, data (sources, writes, personal data, retention), constraints, tradeoffs, proof, delivery (target, rollout, undo).

A longer interview (batches of 5-10) belongs to the grill-me skill.

Continue rounds until each acceptance check can be written as pass/fail and no open decision changes the build. If the user stops the interview, put the rest under Open questions and Assumptions; never invent the answers.

Gate: the round has at most 4 numbered multiple-choice questions, each with option A recommended and a reason, and no spec file was written before the answers.

### 4. Write the spec

Location: where the repo keeps specs; else `docs/specs/<short-name>.md`. Outside a repo: the `where-to-save` skill if present, else an editable document the user names. One file only.

Output contract: these sections, in this order; omit a section with no content.

```markdown
# Spec: <name>

Status: Draft | Approved <date> · Owner: <role> · Updated: <date>

## Goal
<1 to 3 sentences: the problem, for whom, the result>

## Done
<the outside proof that the work is complete, in one or two lines>

## Requirements
- R1. <one behavior or constraint, testable>

## Out of scope
- <what this work does not do>

## Edge cases and errors
- E1. <condition> -> <required behavior>

## Constraints
- <platform, compatibility, performance, security, data, cost, dates>

## Decisions
| ID | Decision | By | Date | Alternatives rejected, and why |

## Acceptance checks
| ID | Covers | Check (command or observation) | Pass when |
| A1 | R1, E1 | ... | ... |

## Assumptions
- <assumption> · source · confidence (high / medium / low)

## Open questions
- <question> · who answers · what it blocks

## Risks
- <risk> · REC: <what to do>
```

Rules:
- State what the work must do, not how. Give an implementation detail only when the user decided it or a constraint needs it.
- Each requirement is one testable statement. Each R and each E has at least one A, and each A names its R or E in "Covers".
- An acceptance check passes or fails from outside the author: a test, command, source data, measurement or standard. If none exists, propose the smallest one and mark it REC.
- Decisions table: only what the user said, with "By: user". Your own proposals never go there: each stays where it belongs (requirement, edge case, check, risk) and ends with "(REC)".
- The file stands alone: a new session with only this file and the repo can build the work. Full paths and full URLs.
- No personal data or secrets; invented data in examples. One fact in one place; link, do not copy.

Gate: one file at the location above; sections in contract order.

### 5. Check, then stop

- Each user answer is in the spec. Nothing is in the spec that the user did not say or approve, except Assumptions and REC items.
- Each R and E has an A; each A names its R or E. List the R and E IDs, tick each against the "Covers" column, and add an A for any ID left over before you reply.
- Reply with: the path, a summary of 5 lines or fewer, the open questions, and a request for approval. On approval, set "Status: Approved <date>".

Gate: the reply ends with the approval request; no build started in this turn unless the user told you to after seeing the spec.

### 6. After approval

Offer these two texts with the real path; do not run them unasked.

```text
Read <path to the spec>. Build what it specifies and nothing more. Then run each acceptance check and report its command and output. If the spec is wrong or incomplete, stop and tell me; do not guess.
```

```text
Use a subagent to review the diff against <path to the spec>. Check that each requirement is implemented and each listed edge case has a test. Report gaps that affect correctness. Skip style.
```

Run the build in a new session so it starts with a clean context. If the required behavior changes during the build, change the spec first, get approval, then change the code.

Gate: the reply holds both texts with the real spec path; neither was run.

## Test record

Eval cases and results are in `evals/` beside this file (`baseline-results/` before the rewrite, `final-results/` after). Re-run with `claude plugin eval . --runs 3 --allow-tools Write,Edit` from this directory after any change. Without that CLI, give each case's `prompt.md` to a fresh session with this skill and grade the reply against its `graders/*.md`.