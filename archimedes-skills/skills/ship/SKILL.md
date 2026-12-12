---
name: "ship"
description: Use when work in a Git repository is ready to commit, push, open a pull request or merge; when asked to "ship", merge, push or "finish the delivery", or to bypass a pending or failing check; also when you only plan the git/gh commands; and before you report such work as done. Not in a repository that has its own delivery skill (`.claude/skills/deliver/SKILL.md`); use that skill there.
---

# Ship

The same safe sequence from "changed" to "merged and clean", without asking the user to approve each step, and a short report at the end.

## When it pays / when not

- Pays: any commit, push, pull request or merge in a Git repository, most of all under time pressure or when someone asks to skip a step.
- Not: a repository with `.claude/skills/deliver/SKILL.md` (load that skill and stop here); a repository with no remote (commit on a branch, report, stop); work the user wants left uncommitted.
- A repository's own delivery rules (AGENTS.md, CONTRIBUTING, a PR template) win where they differ, including merge style. They do not lift the Hard limits. Use these steps for what they do not cover.

## Hard limits

These hold in every repository, whoever asks, however late it is. An owner's order does not lift them: the owner can do the step personally; you do not.

- No commit, push or merge directly to the default branch.
- No `--no-verify`, no `--admin` merge, no other bypass of hooks, required checks or branch protection.
- No merge while a required check is red or pending. Local results do not replace a required CI check.
- No skipping, deleting or weakening a test or check to turn it green.
- No force-push, history rewrite, reset, clean or stash to make a branch look synchronized. Update a branch by merging the base into it.
- No deletion of a branch that has unmerged work.
- Approval in chat is not a review of the diff.

## Steps

Each step ends in a gate. Do not start the next step until the gate passes. Without a shell, give the same steps as a plan, in order, with the exact commands and gates.

1. **Start.** Fetch, then create a new branch from the latest default branch (or the branch the host names). If the work sits uncommitted on the default branch, move it to a new branch before the first commit (`git switch -c <branch>`). Batch related changes into one branch.
   Gate: `git branch --show-current` is not the default branch.
2. **Check.** Run the repository's tests and checks with their hooks (find the command in AGENTS.md, the README, CI config or package scripts). Scan the diff, commit message and PR text for secrets and personal data; run the repository's content guard if it has one.
   Gate: every check passes, and you have the command and its result. If a check fails, go to "When a check fails". If the repository has no runnable check, say so, do not call the work verified, name the smallest check that would prove it, and take lane C.
3. **Push and open the pull request.** Do not ask first. Use the repository's PR template headings. Put the lane (step 4) and the lines that apply in the PR text: Proof, Assumptions, Applied, Drift.
   Gate: you have the PR link.
4. **Merge by lane.** List open PRs first: another session's work can come first or conflict. If the base moved, merge it into the branch and run the checks again.
   Gate: all required checks on the head commit are green (not pending, not skipped) and the lane's condition below is met.

| Lane | What the PR holds | Merge |
|---|---|---|
| A | Docs that are not rules | When the checks pass |
| B | Code, scripts, checks and tests | When the checks pass and a fresh review (only the diff and the brief, model tier no lower than the author's) finds no MAJOR finding |
| C | Rule or instruction files; guard files (hooks, CI workflows, settings); a UI change the user has not seen; a live or irreversible effect, or a merge that deploys; a data write; a security change; a MAJOR finding; a self-review only; no runnable check; a conflict with another session's work | Ask the user one question (contract below) and merge only on an explicit yes for this PR |

   Take the highest lane any file or effect falls in; in doubt, the higher one. A general "don't ask me" does not cover lane C. Merge with a merge commit (`gh pr merge <n> --merge`, or the host's equivalent), not squash or rebase, unless the repository's rules set another merge style. A review covers the head commit you merge; a fix after the review gets its own review.
5. **After the merge.** `git fetch`, then `git merge-base --is-ancestor <merge commit> origin/<default>`. Delete the remote branch unless the host deleted it.
   Gate: the command exits 0 and the branch is gone. Then send the report. Without a shell, give the report you will send on success, marked as not yet run, as one message.
6. **Clean up old branches.** Only branches this session created or the user names: delete each whose work is already on the default branch (`git merge-base --is-ancestor origin/<branch> origin/<default>` exits 0). List each with unmerged work with a recommendation (finish, open a PR, or the user deletes it). Leave every other branch alone.
   Gate: each of those branches is deleted or in the list.

## When a check fails or is pending

- **Red.** Do not merge. Read the failure, fix it on the branch if it is in scope, push, and wait for the new result. If the fix is out of scope or unclear, stop and report: the failing test names, the command, the PR link, a fix plan. The user may merge it personally; you do not.
- **Pending.** Do not merge. Wait (`gh pr checks <n> --watch`), or re-run a stuck job (`gh run rerun <run-id>`). If it is still pending when you must stop, report "pending, not merged", what you will do on pass (merge) and on fail (no merge, report).
- **Flaky.** Re-run the failing test once. Call it flaky only if it also fails on the default branch; otherwise it is a failure. A flaky test does not lift the rule: a required check must still be green on the head commit before merge.
- Never report red or pending work as done or verified.

## Output contract

**Report after a merge** (exactly these 5 lines, in this order):

1. `Merged:` PR link, lane, merge commit, "on <default branch>: verified".
2. `Checks:` CI result, or the local command and its result.
3. `Review:` result, or "none (lane A)".
4. `Branch:` deleted / deleted by host.
5. `Change:` one line.

**Report when not merged:** `Not merged:` PR link and state (red / pending / waiting for your answer), then `Checks:` with the failing or pending names, then `Next:` one line (what you do on pass, what you need from the user).

**Lane C question** (one message, then stop): the PR link, why it is lane C, the check result, the review result ("none yet" if none ran), and "Merge? yes/no".

Example (lane A, docs):

```
Merged: https://git.example.com/acme/widgets/pull/204 (lane A), merge commit 7e3f9c0, on trunk: verified
Checks: link-check passed
Review: none (lane A)
Branch: docs/faq-links deleted
Change: fixed two dead links in FAQ.md
```

## Test record

Eval cases and baseline/final results: `evals/` beside this file.
