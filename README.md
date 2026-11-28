# archimedes_plugins

Personal Claude Code mods that show what Claude does now: progress, subagents, advisor calls, files and the prompt cache.

| Mod | What it shows | Command |
|---|---|---|
| task-progress | One row above the prompt: a spinner and the clock, the goal (the task in progress, else a short Haiku summary of your prompt), a slim 24-box meter, then the estimated percent done and time left (`54% · ~2m left`). The meter keeps its shape in every state; only the color changes: slate while there is no estimate, blue while running with one, amber when done slower or faster than the first estimate (more than 1.25×), green when done on target, red when stopped or failed. It redraws every 150 ms and never moves back inside a turn. It never shows 100% until the turn is done. Terminal: the same row with block characters | `/progress` shows or hides it |
| agents-pane | A side pane, "Agents & files": the session (main conversation, subagents and the total, in tokens and cost, and the `/usage` plan limits), the subagent totals and a cost-share bar, then role chips (press one to hide or show that role), then a lane per agent: the main conversation first, then each subagent, its border in its role color, with its task, cost, role tag (and its type when the type says more), the model in its family color on the desktop (fable gold, opus copper, sonnet steel blue, haiku olive; bold in the terminal), the status word in its status color, run time, and one token row (total, in, out, cache read, write) that ends with … when the pane is narrow. Under each lane, the files that agent touched: ○ read, ● changed, ✔ committed, ◐ in use now, with +added −removed lines. Press a file to open its diff: removed and added lines with line numbers, the changed words marked. Diffs are capped (20 changes per file, 40 lines per change, 300 files). Costs are Claude Code's own estimate, the same as `/cost`. At each turn end it saves those figures and limits (no task text) to `~/.claude/token-log/cost/<session>.json`, for the token-log Stop hook to push; `TOKEN_LOG=off` stops it | `/agents-pane` |
| advisor-watch | Counts advisor calls, for this session and all sessions. Nothing on screen: the task-progress band shows the live count | `/advisor-stats` |
| ag-look | Desktop and mobile only. A look in the style of Antigravity's default dark theme: near-black tinted surfaces, a soft blue accent, clean sans text, replies with no bubble, a soft bubble for your words, muted tool rows. No effect in the terminal | none |
| cache-tax | A row above the prompt before the prompt cache goes cold (5 min before for the 1-hour cache, 1 min before for the 5-minute cache), and a red row after | none |

**file-tree was removed in this version**: its files and diffs are now in agents-pane. If you installed it, remove it:

```bash
claude plugin uninstall file-tree@archimedes-plugins
```

Costs are estimates from Claude Code (the same as `/cost`), not a bill. On a subscription plan they show what the same use would cost on the API; your real limit is the plan's usage limit. Prices: platform.claude.com/docs/en/about-claude/pricing.

## How task-progress estimates the time left

Two sources, best first. Both are rough; expect them to be wrong by a wide margin.

1. **The task list** (TaskCreate, TaskUpdate or TodoWrite): once at least 1 task is done in this turn, time per done task × tasks left.
2. **A guess from the prompt**: before any task is done, the model's guess of the whole turn's length (see the goal call below). Time left is the guess minus the clock. A turn that runs past its guess keeps a floor of time left that grows with the clock, so the percent creeps toward the end and stays under about 90% until the turn is done. A prompt shorter than 12 characters ("yes") gets no guess, and the meter sweeps until a task is done.

Nothing is stored between sessions.

### The goal line

At the start of each turn with a prompt of 12 characters or more, the mod asks Haiku (low effort, one small call, about $0.001) for a 3 to 7 word goal and a guess of the turn's length in seconds (one small call per turn, billed like any other Haiku request and counted in `/cost`). Your prompt text goes only into that call. The answer is kept in the session's state only. A shorter prompt ("yes", "go on") keeps the goal of the turn before. When a task is in progress (TaskUpdate or TodoWrite), its name shows instead.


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
