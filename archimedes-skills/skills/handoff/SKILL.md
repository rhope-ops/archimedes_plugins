---
name: handoff
description: Use when ending/pausing open work, before compaction/new chat, for handoff/resume/archive/title, or resuming work.
---

# Handoff

The project instructions point here. The next session cannot see this chat: it reads only the repo. A fact that is only in chat is lost. If the project has its own handoff rules (a `PROJECT.md` beside this skill, or the project instructions), they override this file.

## Write a handoff

1. The handoff file (`docs/NEXT_PROMPT.md` unless the project says otherwise) is a shared doc: pull just before you edit it, and make small edits, not a rewrite from an older copy.
2. Update the handoff file, within the project's size cap, in its sections:
   - `Updated:` date and time (the project's time zone) and who.
   - State: what is on main (commit), open branches and pull requests (full links), what runs now and who owns it.
   - Approved plan: the plan the user approved, with the approval date; mark each step done as it lands. A plan that does not fit the cap goes in its own file under `docs/reviews/`, with a link here. This section holds the approved plan's steps and state; the plan file itself goes where the project says plans go (not the decisions file). A plan made from a source plan first lists every source item as in, out or later, with a count table; the user approves that list before the plan.
   - Open (in order): the next steps, one line each, with what "done" is.
   - Needs the user: each open decision in one line, with its options and the recommendation.
   - Do not: approaches that failed, with one line of why.
3. Put detailed evidence (logs, tables, review findings) in its own file in the place the project names (`YYYY-MM-DD-<topic>.md`), and link it.
4. A decision by the user: a row in the project's decisions file (date, scope, what it replaces). Memory and threads point to the row. Before the handoff, check that each decision saved to project memory in this session has its row. Where the project keeps a project log, a story event also gets a log row.
5. Write the handoff once for each session or pause, as a commit in the session's last pull request before its last review (a commit after the review moves the head and runs the review again); a handoff-only pull request only when that pull request has merged.
6. In the turn summary, give a resume prompt. This step is its home; other skills point here.
   - One code block, at most 100 words, that stands alone: goal, state, approved decisions, next step, full links.
   - Its first line is the next session's title without the date and pull request number (`Orders · Build round R31`), so that session starts named and adds its own date ("Session names").
   - Each claim in it is true on origin now (a commit that is pushed, a pull request that exists): the next session checks them.
   - Add the session token summary, where the project has a tool for it, to the resume prompt.
7. Before you say a session can be archived: step 6 of "Session names".

## Session names

The user finds sessions by project and task. The steps need the session tools of a Claude cloud session (`set_session_title`, `set_session_tags`, `list_sessions`, `archive_session`). Without them, skip this section.

1. Title: `<Short name> · <Task, 2-6 words> · YYYY-MM-DD`. The short name is the project's short name (when it is missing: the first word of the project name); the date is the day the session started, in the project's time zone; the task says what the session does, not what it was asked ("Build round R30", "Title bar fix, engine v23"). Set it at the start. Keep a title that already has this form (a resumed session); a title from a resume prompt gets today's date.
2. Tag: `project:<short name in lower case>` (for example `project:orders`), once.
3. Pull request: when the session opens its first pull request, add ` · #<number>` at the end (`Orders · Title bar fix · 2026-11-19 · #118`). Later pull requests do not change the title.
4. Child sessions: a session you create gets a title of the same form and the same tag.
5. SESSIONS: list the sessions with this project's tag; report in one line each those that wait on the user (status "blocked", or a summary that names an action of the user), with their titles.
6. Archive: archive your own session, or a session that you did not create, only when the user asks in their own message. Exception: a coordinator archives its predecessor as the delegate skill "Child sessions" step 8 says. When every pull request of the session is merged (its own, and those of the agents and scheduled tasks it started), nothing waits on the user, and no agent or scheduled task it started is pending, write in the turn summary that the session is ready for the user to review and archive. Even then, archive it only when the user asks in their own message. Otherwise, leave it open. A coordinator deletes its repeating wake task (`delete_trigger`) and ends its pull-request subscriptions (`unsubscribe_pr_activity`) when no child and no plan row it owns is open; then this step applies to it.
7. Archive a child session: a coordinator may archive a child session that it created when the proof comes from outside the child: each of its pull requests is merged or closed, the required checks on the last head were green, a fresh review passed, no agent, child session or scheduled task that the child started is pending, and nothing waits on the user. The child's own report is not proof. List each archived child, with its pull requests, in the turn summary. Steps: the delegate skill "Child sessions".

## Start from a handoff

1. Read the handoff file as the project instructions say. After a restart or a compaction, check the git state, then continue the approved plan from its first step that is not done. Do not review the plan again or ask approved questions again; code reviews and checks still apply.
2. Check each claim against the repo before you act on it: is the commit on origin/main, is the pull request still open, does the file exist? A claim that fails is drift: report it.
3. If the handoff and the current request conflict, say so; the project's order of authority decides.
