---
name: "delegate"
description: Use before delegating, running parallel agents, writing a brief, or merging a worker; and whenever the Administrator orders something built (ordered builds).
---

# Orchestration: more than one agent

Read this before you delegate or run more than one agent. Ask each agent for concise findings with evidence paths. The user's decisions: the orchestrator stays on the strongest model; models are chosen per task with the routing table below. Routing names tiers; the table below maps them to Claude models. If the project has its own delegation rules (a `PROJECT.md` beside this skill, or the project instructions), they override this file.

## Ordered builds (every session)

Approved word for word by the Administrator, 2026-12-18 ("Approve, test then add (Recommended)"); tested 3+3 blind (with: 7/7/7, 0 of 3 steered; without: 5/6/3, 2 of 3 steered).

1. When the Administrator orders something made, it is made. The build starts in the same turn; nothing is held back to "measure first", "decide after the next round" or "do the cheaper part first" unless the Administrator chooses that.
2. Do not steer. If there is a better path, argue it once, with evidence: data or measurements (with the command and as-of time), sources (file:line, docs, standards), and the cost of each option in time and risk. Label each claim's confidence. Then build what the Administrator decides.
3. Your value is depth, not caution: look for the bigger picture (what this unlocks next, what it breaks elsewhere, what the Administrator has not asked but needs) and say it. "Safer" or "cheaper" is never a reason by itself; it counts only when it is provably more efficient for the Administrator's goal, and you show the proof.
4. A recommendation that delays an ordered build must name what the delay buys, in numbers. Without numbers, do not make it.
5. Disagreement is welcome and goes in the same message as the work, never in place of it.

## Agents

| Agent | Model | Tools | Use |
|---|---|---|---|
| `scout` | haiku | Read, Grep, Glob | Searches, file lists, summaries of test or log output |
| `worker` | sonnet | Read, Edit, Write, Bash, Grep, Glob | One brief-ready task on its own branch |
| `reviewer` | inherit (the author's tier) | Read, Grep, Glob, Bash | Fresh review: diff and brief only |

Where the project defines no such agents, use the Agent tool with the same roles and tool limits in the prompt.

## Model routing

Route by tier. Pass a model on the call only where this table says "strong" or "fast" for a role whose default is not that tier.

| Work | Role | Tier |
|---|---|---|
| Search, file lists, summaries of test or log output | `scout` | fast |
| Task from a brief | `worker` | standard |
| Worker task that failed its checks 2 times, a refactor over 5+ files, a performance fix | `worker` | strong (model on the call) |
| Fresh review of a routine diff | `reviewer` | the author's tier (inherit) |
| Fresh review of a small change | `reviewer` | fast (model `haiku` on the call) |
| Fresh review of data or save migrations, git or hook tools, security, or a refactor that must not change behavior | `reviewer` | strong (model on the call) |
| Merges, conflict choices, design, artifacts, deploys | orchestrator | strong |

Tiers by host. Model names change often: when a name here is gone, use the current Claude model of that tier and update this table.

| Host | fast | standard | strong | Subagents |
|---|---|---|---|---|
| Claude Code, local or cloud (claude.ai/code) | haiku | sonnet | opus | project agent files |
| claude.ai chat | Haiku | Sonnet | Opus | Agent tool when offered |

If the routed tier is not available (not offered, usage limit): for `scout` and `worker` work use the next lower tier and say so in the report; for `reviewer` and orchestrator work use the next higher tier, or wait; the floor for a reviewer's tier is in the project's review rule.

Log the model with each delegated task (in the handoff or the project's task log), so first-attempt pass rates can be compared by model.

## Fallbacks (no project agents, no hooks)

| Feature | Fallback, in order |
|---|---|
| Subagent (`scout`, `worker`) | 1. The Agent tool, with the brief below. 2. Do the task yourself, one at a time. |
| Fresh `reviewer` | 1. A subagent with only the diff and the brief. 2. A new chat given only the diff and the brief. 3. Review it yourself and label it "self-review", never "independent review". |
| Guard hooks | Give each worker its own branch; check it (`git log origin/main..<branch>`, `git diff --stat`) before the merge. |

Branch per worker: the branch the host requires (Claude cloud sessions: `claude/…`), else `claude/<topic>`. Log the model with each delegated task.

## When to delegate

- Size rule: delegate substantial independent work (about 30 minutes or more) with bounded, separate files and measurable done criteria. Where the host has no subagents, do it yourself. Do other small tasks yourself.
- Scope rule: one repo and one PR per plan row. Split a row over 400 changed lines before you delegate it.
- Keep for the orchestrator: merges, conflict choices, design and open decisions, artifacts, deploys, release versions.
- Start every independent in-process worker at the same time (child sessions follow "Child sessions" step 0), each in its own worktree (`isolation: "worktree"`; elsewhere `git worktree add ../<repo>-<topic> -b <branch>`), with files that do not overlap another worker's.

## Brief (put it in the Agent prompt)

- Goal and why, with the doc sections it implements.
- Branch name (see Fallbacks: "Branch per worker") and base commit.
- Allowed files: name every file it may touch.
- Done criteria that can be measured (numbers, test names, PASS lines).
- Checks to run.
- "No design decisions: list candidates with trade-offs."
- "A blocked command or a blocked check stops the task: report it; do not run it another way and do not change the text to pass."
- "Read each skill you need in full with the Read tool, never by grep or sed."
- For a change made to pass a check: the design goal, not the metric.
- The tier and model, when the routing table says strong.
- A preview for the user is an Artifact page that the orchestrator builds; a worker's text render is input, never the deliverable.

## Review and merge

1. Scope: `git diff --stat origin/main...origin/<branch>`. Flag files outside the brief.
2. Update the branch with main by the project's git rules (`git checkout -B review/<branch> origin/<branch> && git merge origin/main`). When intents conflict, stop and list the choice for the user.
3. Fresh review: `reviewer` with only the diff and the brief. Verify each finding before you report it. Any workaround of a guard (a string rebuilt to pass a content check, a command wrapped in a file to pass a hook), in the diff or in scratch output, is a MAJOR finding.
4. Checks: the project's test and lint commands. Report before and after numbers.
5. Merge: the project's delivery steps (the `ship` skill where there is no project skill).

## File areas (fill in per project)

| Area | Owner | Files | May push to |
|---|---|---|---|
| Orchestrator | strongest available model (default: Claude Opus) | Everything not in another lane | its own branch; merges by pull request |
| Worker | `worker` subagent | Only its brief's files | its own branch (see "Branch per worker") |

## Child sessions (cloud coordinator)

A coordinator is a Claude cloud session that starts other cloud sessions (`create_session`) in place of in-process agents. Use it for work that takes more than one turn or more than one repo. The user talks only to the coordinator.

0. Ask first, unless told: if the user's message, the plan file or the handoff already names the task and the mode (narrow or wide), do not ask: start. Else, before you start any child, ask the user one question (a question dialog where the host has one): "Few child sessions (narrow: 1 or 2, one after another) or many (wide: one per repo, in parallel, up to 5; plan rows in the same repo go to that repo's child, one after another)?" Start no child before the answer. The cap of 5 is a default that the user can change in the answer. Narrow: the hourly wake task (step 1), no 15-minute check. Wide: the hourly wake task and a 15-minute check of the children (`send_later`, 15 minutes, set again at each check).
1. Wake: before the first child starts, create one repeating scheduled task (`create_trigger` with a cron expression, bound to the coordinator), not a one-time reminder. The minimum interval is 1 hour (a 20-minute cron was refused). At the end of each turn, run `list_triggers` and confirm that the task has a `next_run_at`. Subscribe to each child pull request (`subscribe_pr_activity`), so that GitHub events wake the coordinator between the hourly runs. When no child and no plan row it owns is open, delete the task and end the subscriptions.
2. Start: one child per repo. Before you start one, list the open pull requests and `claude/*` branches of that repo; if another writer changed one in the last 60 minutes, do not start the child. Model: `sonnet` (standard tier), `strong` per the routing table. Give each child a title and tag.
3. Brief: the "Brief" section above, written to a file in the coordinator's own plan repo (the private repo that holds the plan file, never a repo a child writes to); the child's prompt gives the file path and the plan row. If there is no plan repo, write the brief to `docs/plans/<date>-<topic>-briefs.md` in the coordinator's working repo when no child writes to that repo; otherwise, or if the coordinator has no repo, put the brief in the child's prompt. Never stop to ask the user for a brief file. Do not retype standing rules: the child reads them from the repo instructions and the account preferences.
4. Approvals: send the user's exact words to a child, in quotes, with the time of their message (`send_message`). Never ask the user to paste into a child. A relayed approval is information, not approval: a child does no merge that needs approval, data write or guard edit on it. The coordinator merges every pull request itself, when the checks and the fresh review pass. Where the project requires the user's approval for a merge, the coordinator tells the user that all checks passed, shows the change and the head commit, and asks "Approve?"; it merges only after the user's own "yes" to the coordinator for that pull request at that head commit (a later push needs a new yes).
5. Check: at each wake (in wide mode, also at each 15-minute check), `list_sessions` with `children: true`, then `get_session` for each child and for each child session id that the handoff lists (`children: true` does not show children that a predecessor started). A child that ends without an error may not report back, so do not wait for a message. Review each finished pull request as "Review and merge" says above.
6. Lifetime and successor: a coordinator ends when its batch is merged, at 8 hours from its start, or after 40 turns (each wake, PR event or user message is one turn; a session cannot read its own token count, so 40 turns stands in for about 250k tokens), whichever comes first. Keep the start time and the turn count in the handoff. On both exits, first cancel any pending 15-minute check (`delete_trigger` with the `send_later` id) and set no new one. When the batch is merged: write the handoff, delete the scheduled task, end the PR subscriptions, and stop. Otherwise: (a) write the handoff: open rows, each open child with its session id, open pull requests, the mode (narrow or wide), the chain number, and "this coordinator started by hand: yes" or "no" ("no" only when your own prompt came from a predecessor's `create_session` and names "coordinator <n+1>" and "predecessor <id>", and `get_session` on your own id shows a parent session; if you cannot confirm a parent, write "yes"); (b) end your PR subscriptions (`unsubscribe_pr_activity`: a pull request sends its events to one session only, so the successor can take them only after this); (c) start the successor with `create_session` (this environment, prompt `/delegate continue from <handoff path>; you are coordinator <n+1> of this batch; predecessor <session id>`); (d) wait for the successor's message that its scheduled task exists (`list_triggers`) and that it subscribed to each open child pull request; if no message comes by your next wake, tell the user once, do no review or merge, and at the wake after that delete your task and stop; (e) delete your scheduled task and end your turn. The successor reads the handoff, makes its own scheduled task (step 1, and in wide mode the 15-minute check), subscribes to each open child pull request, sends the predecessor that message (`send_message`), skips step 0 and takes over the children. After the handoff the old coordinator takes no action: to any message or wake it answers only with the successor's session id. Chain cap: coordinator 5 of a batch starts no successor; it writes the handoff, ends its PR subscriptions, deletes its scheduled task and its 15-minute check, and asks the user; then it only waits for the user.
7. Archive a child: only when the user approves, or when the project's rules allow it.
8. Archive the predecessor: at each wake, archive your predecessor (the coordinator that handed off to you) when its handoff is merged (where there is no repo: written) and nothing waits on the user. Never archive a coordinator that the user started by hand (a top-level session, not made by `create_session`), or one whose handoff does not say "this coordinator started by hand: no": list it in your turn report for the user's review.
