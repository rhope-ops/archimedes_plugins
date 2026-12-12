---
name: "grill-me"
description: "Use when the user asks to be grilled or interviewed before work, or gives the answers to such an interview and asks for the result. Also use, unasked, before a large plan, design, rule change, or end-to-end review with no build in the request. Not for build requests (spec covers those)."
---

# Grill me

An interview that settles a piece of work's open decisions before anyone plans or builds it. It ends with the settled answers written once. It does not plan or build.

## When it pays / when not

- Pays: many decisions that only the user can make, in a plan, design, rule change, or a review that turns into a plan.
- Not: a fix, a one-file change, or a question with one answer. Do that work; do not interview.
- Not unasked. If the user did not ask and the work is large (and is not a build), the whole reply is one line: "Grill me first? About 15-30 questions in batches." Write no plan, code or file until they answer.
- A build request: the spec skill owns it and makes the offer. If it is not installed, run this skill and put pass/fail checks under Next step.

## Steps

### 1. Read before you ask

Read the request and the files, decisions and code it names. Never ask what you can check.

Gate: the trace shows a read or search before the first batch, or the reply says there was nothing to read.

### 2. Plan the questions

List the open decisions first, then count them. Ask one question per open decision, most-blocking first: an answer that changes later questions goes first. Large work usually has 15-30; a small choice may have 3. Never add questions to reach a number.

Gate: the first batch starts with "Batch 1 of about M (about Q questions in total)".

### 3. Ask one batch

- 5-10 numbered questions; if fewer than 5 are open, ask them all in one batch. Each has 2-4 lettered options. A is the recommended one, marked "(Recommended)" with a one-line reason. Use free text only for a name, number or date.
- Write the batch as numbered text. A question dialog that holds only 4 questions is not used for a batch.
- Ask nothing else in the reply. Name the next batch's topics in one line.

Gate: 5-10 numbered questions (or all open ones, when fewer than 5), each with A marked Recommended and a reason; no plan, code or file in the reply.

### 4. Next batches

Accept short answers ("1A 2C 4: 30 days"). Record each answer. Drop the questions the answers made moot, add the new ones, and update M.

Gate: no answered question is asked again; each header shows the new count.

### 5. Stop

Stop when no open decision changes the work, or when the user says stop or asks you to choose. Then never present your choice as theirs: each choice the user did not make is marked REC in the result and also listed under Open questions.

Gate: every decision in the result has the user's answer or a REC mark.

### 6. Write the result

Write the output contract below where the repo keeps decisions; else in an editable document the user names; else in the reply. For build work, end with one line: "Turn this into a spec?"

Gate: the result has one row per answered question, and the reply asks no new batch.

## Output contract

```markdown
# Decisions: <topic>
Date: <date> · By: user

| # | Question | Answer | Reason (user's, if given) |

## Open questions
- <question> · what it blocks

## Assumptions
- <assumption> · source · confidence (high / medium / low)

## Next step
<one line; for a build with no spec skill, the pass/fail checks>
```

Example row (other domain): `| 3 | Who can cancel a class booking? | B. The member and the front desk | Members cancel late at night |`

## Test record

Cases and results: `evals/` and `evals/RESULTS.md` beside this file. Re-run with `claude plugin eval . --runs 3`. Without that CLI, give each case's `prompt.md` to a fresh session with this skill and grade the reply against its `graders/*.md`.