# archimedes_plugins

Personal Claude Code mods that show what Claude does now: progress, subagents, advisor calls, files and the prompt cache.

| Mod | What it shows | Command |
|---|---|---|
| task-progress | One row above the prompt: a spinner and the clock, the goal, then the estimated percent done and time left with its basis (`54% · ~2m left · plan 2`). After an advisor call in the turn, a small chip sits before the estimate: `✦ Fable 2 · 4m` (the advisor model from the `advisorModel` setting, the calls in this turn, the time since the latest call). The chip is the first thing to go when the row is narrow. The goal is `step 2 of 5 · <task in progress>` when the task list has tasks, else a short Haiku summary of your prompt. On desktop and phones the row itself is the bar: a soft tint fills its background from the left, with a brighter edge where the fill ends, and a faint glow drifts across while there is no estimate yet. The color shows the state: slate while there is no estimate, blue while running with one, amber when done slower or faster than the first estimate (more than 1.25×), green when done on target, red when stopped or failed. It redraws every 150 ms and never moves back inside a turn. It never shows 100% until the turn is done. It keeps one small record of each finished turn between sessions (the guess, the real length, the task count; the newest 50), to correct the guess. Terminal: the same row with a block-character bar | `/progress` shows or hides it |
| agents-pane | A side pane, "Agents & files", in this order: **This turn** (API calls, output tokens and cost, each next to your median and p90 with the word `normal` or `above p90`; a seed baseline until 20 turns are stored; then the model-fit grade of the last turn), **Agents** (role chips that hide or show a role, then a lane for the main conversation and each subagent, running first), **Files** (one card for the session: `<N> files changed +a −d`, closed at first; press it to see a tree: one row per folder, its files under it, each with `A` (added in this session, green) or `M` (changed), its type, name and `+a −d`; press a file to see its diff. The diff lines have syntax colors from the file's type, and a changed word keeps its darker mark. When the pane is 96 columns or wider, the diff is side by side: old on the left, new on the right, each with its own line numbers), **Session** (the `/cost` total, main and subagent cost, a cost-share bar, one line with agent time, wall clock and plan limits, and a `Token detail ▸` toggle) and **Turn history** (one row per turn). A lane has: a status icon (blue ● running, green ✓ done, red ✕ failed), the role in its color, the title and the cost; then the model, the time and the tokens; then the brief; then the review verdict badge and the skill chips; then `N files ▸` for the files the agent changed. Colors mean one thing each: green is done or normal, red is a problem (failed, or a MAJOR finding), amber needs attention (above p90, or a skill read in a slice); added and removed lines use the diff colors. Lanes have no model color, no status word and no role-colored border. Costs are Claude Code's own estimate, the same as `/cost`. At each turn end it saves those figures and limits (no task text) to `~/.claude/token-log/cost/<session>.json`, for the token-log Stop hook to push; `TOKEN_LOG=off` stops it | `/agents-pane`, `/model-fit` |
| advisor-watch | Counts advisor calls, for this session and all sessions. Nothing on screen: the task-progress band shows the advisor chip (`✦ Fable 2 · 4m`) | `/advisor-stats` |
| cache-tax | A row above the prompt before the prompt cache goes cold (5 min before for the 1-hour cache, 1 min before for the 5-minute cache), and a red row after | none |

**Account skills**: `archimedes-skills/` is the one source of the account skills. They reach claude.ai by upload, not by a plugin install; see `archimedes-skills/README.md`.

**file-tree was removed in this version**: its files and diffs are now in agents-pane. If you installed it, remove it:

```bash
claude plugin uninstall file-tree@archimedes-plugins
```

Costs are estimates from Claude Code (the same as `/cost`), not a bill. On a subscription plan they show what the same use would cost on the API; your real limit is the plan's usage limit. Prices: platform.claude.com/docs/en/about-claude/pricing.

## How task-progress estimates the time left

Two sources, best first. Both are rough; expect them to be wrong by a wide margin.

1. **The task list** (TaskCreate, TaskUpdate or TodoWrite): once at least 1 task is done in this turn, time per done task × tasks left.
2. **A guess from the prompt**: before any task is done, the model's guess of the whole turn's length (see the goal call below), corrected by the stored turns (see "How the guess is corrected"). Time left is the guess minus the clock. A turn that runs past its guess keeps a floor of time left that grows with the clock, so the percent creeps toward the end and stays under about 90% until the turn is done. A notification is not a prompt that you typed: the goal call is not made for it. When Haiku answers `none` or says it cannot tell, the band shows the task in progress, else the goal of the turn before, else the first 7 words of your prompt.

A prompt shorter than 12 characters ("yes") gets no guess, and the meter sweeps until a task is done.

The clock shows the whole turn. A message that you send in the middle of a turn, and a notification (for example from a background agent) less than 120 seconds after the turn ended, continue the same clock. A prompt that you type after the turn ended starts the clock at 0:00.

The band shows the basis after the time left: `plan 2` (2 tasks done in this turn), `guess` (the raw guess) or `guess cal 7` (the guess corrected by 7 stored turns).

### How the guess is corrected

1. At the end of each turn that ends with an answer, the mod stores one record: the guess in seconds, the real length in seconds, and the number of tasks. It keeps the newest 50 records.
2. A record with no guess does not count as a sample.
3. When 5 or more records have a guess, the mod multiplies the new guess by the median of (real length ÷ guess) over those records.
4. With fewer than 5 samples, the mod uses the raw guess.
5. An estimate from the task list (1 task or more done in this turn) always wins.
6. task-progress stores only turns that ended with an answer, because only those give a true length. The pane stores every turn, because the spend of a stopped turn is real.
7. A turn that continues after a notification keeps one record: the later record replaces the earlier one.
8. The stored length of a continued turn leaves out the idle time between its end and its continuation. The band clock still shows the whole span.

### The goal line

At the start of each turn with a prompt of 12 characters or more, the mod asks Haiku (low effort, one small call, about $0.001) for a 3 to 7 word goal and a guess of the turn's length in seconds (one small call per turn, billed like any other Haiku request and counted in `/cost`). Your prompt text goes only into that call. The answer is kept in the session's state only. A shorter prompt ("yes", "go on") keeps the goal of the turn before. When the task list has tasks (TaskCreate, TaskUpdate or TodoWrite), the goal line shows `step <n> of <total> · <task in progress>`. The number n is the tasks done plus 1, never more than the total. With no task in progress, the summary follows the step count.

## What the pane measures

The pane has these sections, from top to bottom. Colors: green is done or normal, red is a problem, amber needs attention, blue is running or waiting. Each number is Claude Code's own data; the mod does not guess any of them. A number that Claude Code does not give shows as `n/a` or `–`.

1. **This turn**: the numbers of the turn that runs now (or of the last turn), next to the median and p90 of your stored turns, with one status word for each row: `normal` or `above p90` (amber). The columns are now, median, p90 and status.
   - **Turn**: one prompt of yours and everything that runs until the answer ends.
   - **API calls**: the model replies in the turn, from the main conversation and all subagents.
   - **Output tokens**: the output tokens of those replies.
   - **Cost**: the change of the session `/cost` estimate from the start to the end of the turn. It is `n/a` when Claude Code has no estimate.
   - **Model fit**: one line under the numbers for the last finished turn: the main model, the size of the turn, and a word. `fits` (green), `go lighter` (amber: the model is 2 or more tiers above the turn, for example `Opus · light turn · Haiku would likely do`) or `go heavier` (amber: the turn needed a larger tier). Size: **light** = 6 calls or fewer, 4,000 output tokens or fewer, no files changed and no subagents; **heavy** = more than 40 calls, more than 30,000 output tokens, more than 8 files changed or more than 2 subagents; **medium** = the rest. Tiers, small to large: Haiku, Sonnet, Opus, Fable. This is a heuristic, not a measurement. `/model-fit` shows your newest 20 turns as a table with an empty "Your model" column: fill it in and send it to Claude to tune the thresholds. Each stored turn keeps its main model and its count of changed files for this.
   - **Median and p90**: the middle value and the 90th percentile (nearest rank) of the stored turns. The mod stores the newest 200 turns between sessions. With fewer than 20 stored turns, it shows a seed, labeled `seed (week of 2026-11-23)`: median 7 calls and 3,400 output tokens; p90 53 calls and 38,000 output tokens. The seed has no cost, so the cost row shows `n/a` and no status word.
2. **Agents**: the role chips (press one to hide or show that role), then a lane for the main conversation and for each subagent, running first, then finished.
   - Line 1: a status icon, the role in its color, the title, and the cost.
   - Line 2: the agent type (only when it says more than the role), the model, the run time and the tokens. For the main conversation: its model, the turn time and its tokens.
   - Line 3: the brief: the first 2 lines of the prompt that started the agent, at most 160 characters.
   - Line 4: the review verdict and the skill chips.
   - **Review verdict**: for a lane with the reviewer role, the numbers on the `VERDICT: MAJOR <n> · MINOR <m>` line of its last text. The verdict comes only from the last line of the reviewer's final text that has this form (the colon after VERDICT is required; backticks or bold marks around the line, a trailing period, trailing spaces, and `|` or `,` in place of `·` are accepted). With no such line, the pane hides the verdict. Only an agent with the reviewer role gets a verdict. A MAJOR number above 0 shows as one red badge; a MAJOR number of 0 shows as a neutral badge.
   - **Fix rounds**: shown on a reviewer lane only when more than 1 reviewer agent ran in the turn of that lane: the number of reviewers minus the first one. A lane from an earlier turn shows the count of its own turn.
   - **Skill chips**: each skill that the agent loaded, with the method. `tool`: the Skill tool. `read`: a Read of a SKILL.md file. `slice`: a shell command that shows part of a SKILL.md file (grep, sed, head, tail, cat or awk). A slice is amber, because a part of a skill can miss steps.
   - **N files ▸**: press it to see the files the agent changed or committed (the rows show `+added −removed`). A lane that changed no file shows `0 files` and has no toggle. The state of each lane is kept.
3. **Files card**: a card with the files that agents changed in this session: `<N> files changed +<added> −<removed>`. It is closed at first; press it to list the files. Each row has a dim file-type label, the file name, the folder (cut from the left, so its end stays) and the added and removed lines. Press a row to see its diff. A file that was only read is not listed. The card is not shown when no file was changed. On the terminal it is one totals line.
4. **Session**: one total, the `/cost` estimate of the session, then the main conversation and the subagents (two columns: label and cost), the cost-share bar (main and each role, by cost), and one line `Agent time … · wall clock … · plan limits …`. The bar has no accessible label: the mod API has no label prop on a Box or a Text. `Token detail ▸` shows the token split (input, output, cache read, cache write); its state is kept. The terminal shows the token detail always.
5. **Turn history**: one row for each turn of this session: number, length, calls, output tokens, cost and cache breaks. A row is amber when its calls or its output tokens are more than p90.
   - **Cache break**: one model reply where input tokens plus cache-write tokens are more than 100,000.
- **Cost record for the token log**: at each turn end the pane writes the `/cost` record (version 1, all older keys unchanged). It has one more key, `turns`: the newest 200 turns of the session, each as `{"started_at": "2026-11-30T15:00:00.000Z", "ended_at": "2026-11-30T15:01:01.000Z", "usd": 0.5}`. `started_at` is the moment the pane read the `/cost` estimate at the start of the turn. The `usd` value is the change of the session `/cost` estimate over the turn. A turn with no cost is left out.

The stored records hold numbers and skill names only. They hold no prompt text and no file text.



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
