# Plan: mods redesign: "Waits on me" + "Fleet board" (2026-12-18)

**Problem.** agents-pane shows numbers nobody acts on, and in some sessions it never shows.
- **Proven mechanism** (test `repro.test.ts`; this session's debug log: no open in 2.5 min of Bash, an open 2 s after the first Read): the pane opens only at the first Agent spawn or Read/Edit/Write call. A session that works only through Bash and MCP tools, as a coordinator does, never opens it.
- **The match to "1 in 5" is plausible, not proven** (medium): there is no data from the failed sessions.
- **Second cause, plausible:** any open the mod makes by itself is "unasked". The engine leaves it undrawn below 144 columns, or 110 after the person once opened it (types 3412, 11059). The mod never reads `isPlaced` or `reason`, so nothing shows why.
- **Ruled out by the docs:** a reload does not close a pane (types 3457), and an open with no app attached stays pending and draws when the app attaches (types 22920).
- **Bands:** task-progress and cache-tax draw through `AbovePrompt` and need no open, so they are not affected.
**Feasibility (proven by a probe mod at 17:29 UTC):** a mod can call `$.mcp.call('claude-code-remote', …)` (255 ms) and `$.process.run(['gh','api',…])` (621 ms). No status file is needed.
**Designs (simplest first):** 1. The coordinator writes `~/.claude/fleet.json` and the pane draws it. The data goes stale when the coordinator forgets to write it.
2. The mod reads the data itself (sources below), and agents-pane draws its own row above the prompt, `● 2 wait on you`, only while a wait exists. Pressing it is an asked open, so the pane is placed at any width.
3. Same as 2, plus phone pushes (`$.ui.notify`). A cloud session has no notify channel today.
**Choice: 2.** It uses real data, and the band row removes the open problem, because an asked open is never undrawn.
**Sources:** waits in this session: a pending `AskUserQuestion` or `ExitPlanMode`. A `tool.call` hook stays pending while the dialog is open.
- Waits from children: bucket `blocked` + `needs_action` (if shown, else `blocked · open ↗`).
- Waits that no event shows (a paste, a test round): a tool that the mod registers, `waits_add({what, link, first_action})` / `waits_done(id)`.
- Permission asks are left out, because in auto mode they cannot be read reliably (types 5868).
- Fleet: `list_sessions{children:true}` every 60 s.
- PR: `get_session` gives the repo + `current_branches`, then `gh api repos/o/r/pulls?head=o:<branch>&state=all`, then checks for each open PR every 120 s (`commits/<sha>/check-runs`, read only).
**What changes**
- **agents-pane 1.0.0:** 2 sections, Waits on me and Fleet. The tab title holds the count (`Waits 2`).
  - Fleet shows only when there are children. The only open is the band press or `/agents-pane`. The mod makes no unasked open.
  - A close by hand (`origin: person`) is kept in `$.state`: the mod does not reopen it.
  - Removed: cost, tokens, p90, model-fit, files and diffs, turn history.
  - Kept, with no UI: the token-log `/cost` record (version-1 keys + `turns`), with a test of the written JSON.
- **task-progress 2.0.0:** one row: mark, clock, `step 2/5 · <task now>`, `est. 40% · ~5m` (from the task list only).
  - Removed: the Haiku goal call (cost and latency each turn), the calibrated guess (the README says it is often wrong), and the advisor chip. The orphaned `eta-history` key stays, but nothing reads it.
- **Deleted: advisor-watch** (`/advisor-stats` and its stored count go) and **cache-tax** (est., not measured: a 1 h cache seldom expires during active work. The cost is one full re-read after an idle period).
  - Also: marketplace.json, README, and an uninstall note like the one for file-tree.
- **Proposed, not asked: a quiet alarm.** A child that is `working` with no activity for more than 20 min shows `quiet 24m` and moves to the top. A stuck agent is the most costly thing that nobody sees.
**Colors** (one meaning each): amber = needs you (a wait, blocked, quiet). Blue = working. Green = done or CI passed. Red = failed. Dim = no data or not checked.
**What can go wrong:** the MCP name or the response shape changes. Then the pane shows a dim line `Fleet unavailable: <reason>`, never a blank.
- gh limits. Open PRs only, every 120 s, timeout 20 s. The last good value is kept with its age.
- Never touch nomos, poros or chrysos: a skip list in code. Their rows show `not checked`, and the mod makes no call to them.
- Personal data: the pane only shows what the app shows. Tests and screenshots use invented titles.
**Test:** `claude plugin test`, `validate` and `tsc` for each mod.
- Tests: no open without waits or children; the band press is an asked open; `isPlaced:false` logs its reason; a close by hand stays closed; all 5 buckets → mark, word and color; quiet > 20 min; the skip list; a wait added and done; an MCP error; the token-log JSON.
- Playwright renders of each state with invented data. Then a fresh review to MAJOR 0, then the PR. No merge.
