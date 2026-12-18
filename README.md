# archimedes_plugins

Claude Code mods. Two of them, each with one job.

| Mod | What it shows | Command |
|---|---|---|
| agents-pane | **Waits on me**: each thing that needs you now, with a direct link and the first action: a question dialog, a plan to approve, a blocked child session, or a row the coordinator adds with the `waits_add` tool (a paste into another tool, a test round). **Fleet**: one row for each child session of this session: its status, the time since its last activity, its PR and the PR's CI. While something waits, an amber row above the prompt says `● 2 things wait on you`; press **Open** to see the pane. | `/agents-pane` |
| task-progress | One row above the prompt: the clock, `step 2/5 · <task now>` from the task list, and `~5m left (est.)` once a task is done in the turn. On desktop and phones the row fills from the left with the share of tasks done. | `/progress` shows or hides it |

## The pane

**Waits on me**, newest last. Each row: what waits, the first action, `open ↗` (the link), and its age.

- A question dialog (AskUserQuestion) or a plan approval (ExitPlanMode) in this session: the row stays while the dialog is open.
- A child session in the `blocked` state: its own "needs action" text when the session server gives one.
- A row that the coordinator adds: `waits_add({what, first_action, link})` returns an id; `waits_done({id})` removes it. A row expires after 24 hours.
- Not included: permission prompts. In auto mode a mod cannot tell which ones reach you.

**Fleet**, sorted: needs you first, then failed, working, done. The pane reads the child list every 60 seconds (`list_sessions` on the session server). For each child it finds the PR of the child's branch, and the PR's checks, through `gh api`. A child with an open PR, or with no PR yet, is read again every 2 minutes; a merged or closed PR every 30 minutes. At most 6 children are read in one poll (up to 2 `gh` calls each). When a read fails (a rate limit, a timeout), the row keeps its last good PR and CI. Opening the pane reads the fleet at once.

| Mark | Word | Meaning |
|---|---|---|
| ● amber | blocked | The session waits on you. |
| ▲ amber | quiet 24m | Working, but no activity for more than 20 minutes: it may be stuck. |
| ✕ red | failed | Its last turn failed. |
| ◐ blue | working | It works. |
| ✓ green | ready / done | It has work to review, or it is done. A done session leaves the board after 12 hours. |

CI: `✓ CI` passed (green), `✕ CI 2/9` 2 of 9 checks failed (red), `… CI` running (blue), `merged` (green). The repositories nomos, poros and chrysos are never called: their rows say `not checked`.

Colors mean one thing each: amber needs you, blue works, green is done or passed, red failed. Dim is no data.

The pane opens only when you ask: the **Open** button on the amber row, or `/agents-pane`. It never opens by itself.

The pane writes no UI cost figures. It still writes the `/cost` record for the token-log Stop hook at each turn end, to `~/.claude/token-log/cost/<session>.json` (version 1, with `turns`). `TOKEN_LOG=off` stops it.

## Removed in this version

advisor-watch (`/advisor-stats`) and cache-tax are removed. The cost, token, p90, model-fit, files, diff and turn-history parts of agents-pane are removed. The guessed time from a small model call in task-progress is removed. Its estimate now comes only from the task list.

If you installed a removed mod on your computer, uninstall it:

```bash
claude plugin uninstall advisor-watch@archimedes-plugins
```

```bash
claude plugin uninstall cache-tax@archimedes-plugins
```

**Account skills**: `archimedes-skills/` is the one source of the account skills. They reach claude.ai by upload, not by a plugin install; see `archimedes-skills/README.md`.

## Install on your computer

Plugins that you install once with the "user" scope work in the terminal, in desktop app local sessions and in VS Code on the same computer.

### In the desktop app

1. In a Code session, click **+** next to the prompt box.
2. Click **Plugins**, then **Browse plugins**. If you do not see **Browse plugins**, click **Manage plugins**.
3. Add the marketplace `rhope-ops/archimedes_plugins`.
4. Install each mod that you want from the table above.

### In a terminal (outside Claude Code)

This needs the separate Claude Code command-line tool. The desktop app does not add the `claude` command to PowerShell or to a terminal. If PowerShell says that `claude` is not a cmdlet, use the desktop app steps above, or install the command-line tool first (see the setup page of the Claude Code docs).

1. Type this command and push Enter. You see that the marketplace `archimedes-plugins` is added.

```bash
claude plugin marketplace add rhope-ops/archimedes_plugins
```

2. Type this command and push Enter. Repeat it for each mod, with the mod name from the table.

```bash
claude plugin install task-progress@archimedes-plugins
```

## Cloud sessions

Cloud sessions do not get plugins from your computer. The "Work" cloud environment's setup script clones this repo and loads each mod through `CLAUDE_CODE_PLUGIN_DIRS`.

## Check a mod

```bash
claude plugin validate task-progress
```

```bash
claude plugin test task-progress
```
