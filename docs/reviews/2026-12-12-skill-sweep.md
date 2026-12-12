# Skill sweep: boosters, triggers, duplicates and one home per skill

Date: 2026-12-12 (America/Chicago) · Plan: `docs/plans/2026-12-12-fleet-alignment.md` in rhope-ops/archimedes_lever, phase P2 steps 3 and 4 · Decisions: DEC 7, 9, 10, 12 (`docs/reviews/2026-12-12-fleet-alignment-decisions.md` in the kit).

DEC 12 says: recommend keep, merge or uninstall; change nothing first. This file recommends. It changes no skill.

## Result

| Check | Result | Confidence |
|---|---|---|
| Boosters ("EXTREMELY IMPORTANT", "you do not have a choice", "1% chance", upper-case "MUST", "CRITICAL", "non-negotiable") in own skills | 0 in 18 account skills, 0 in 13 kit skills, 0 in 17 NMB skills, 0 in the 4 mods of this repo | high |
| Upper-case mandates (REQUIRED, ALWAYS, NEVER, ONLY) in own skills | 7: `turn-summary` 6, `pages-and-tools` 1. Kit and NMB: 0 | high |
| Description changes with a measured gain | 0 of 2 candidates (scores below), so no description is changed. This means "no measured gain", not "the old text is best". | low (3 prompts each, 1 run, `--max-turns 2`) |
| Skills in 2 or more homes | 11 by name (8 in the account and a repo, 3 in the kit and NMB), plus 1 by job (`ship` and `deliver`) | high |

Sources (as of 2026-12-12, this session):
- Account skills: the synced copy at `~/.claude/skills/synced/<org>/` (37 skills; `manifest.json` marks 18 as own, each in its own uploaded plugin; the other 19 are Anthropic skills).
- Kit skills: `rhope-ops/archimedes_lever` at commit `7cb2c16`, `.claude/skills/` (13 skills).
- NMB skills: `rhope-ops/no-more-beyond` at commit `5342f3c`, `.claude/skills/` (17 skills).
- The 8 DoD repos are private and not attached to this session. The plan's table (measured 2026-12-12) shows 13 kit skills in each, so the kit row stands for them. Medium confidence: own-layer skills there are P3's scope.
- Command: `grep -rnE 'EXTREMELY|IMPORTANT|CRITICAL|\bMUST\b|do not have a choice|no choice|1% chance|non-negotiable'` over each skill folder.

## Step 3 findings

| # | Skill | Finding | REC |
|---|---|---|---|
| S1 | `turn-summary` (account) | 6 upper-case "REQUIRED" lines. It also holds a second copy of the turn report that is in the preferences, which P2.1 rewrites (DEC 13). Two homes for one rule will drift. | After P2.1, keep the format in one place: the preferences. Cut the skill to what the preferences do not hold, or uninstall it. Lane: the Administrator's text approval. |
| S2 | `ui-design` (account) | Inconclusive: 2 of 3 "style" prompts did not load it in 2 turns, with the old or the new description. The "restyle" run stopped after 1 `find` call and could have loaded it later; the "design system" run started the Artifact design-system type. A "build a page" prompt loads `pages-and-tools`, not `ui-design`, so the "too wide" guess was wrong. | Keep the description. Stop after 1 fix round (MINOR). In the P4 skill prune, rerun with more turns and 3 runs. |
| S3 | `ui-design` vendor packs | 11 "MUST", 8 "CRITICAL", 2 "IMPORTANT" in third-party pack files. "CRITICAL" is a priority label in a table. 4 "MUST" lines are in the slide part of `design-system`, which the user excluded (2026-11-20); 7 are in `impeccable` (`critique.md`, `live.md`, `overdrive.md`) and `ui-ux-pro-max` (`icons.csv`). | Keep. Do not edit vendor text: a local edit is lost at the next vendor update. If the 7 cause a problem, report it upstream. |
| S4 | `pages-and-tools` (account) | 1 upper-case "REQUIRED" ("Output contract (REQUIRED, every time…)"). It marks a fixed output format, not a booster. | Keep, or write "Output contract (every time)" at the next edit. |
| S5 | `verify` (account) | Same job as the built-in `run` skill (launch and drive the app). | Per DEC 9, `verify` lives in the repo; outside a repo the built-in `run` covers it. See H2. |
| S6 | `ship` (account) and `deliver` (kit, NMB) | Same job, two names. The `ship` description already sends the model to `deliver` when a repo has one. | Keep both: `ship` in the plugin for repos with no kit; `deliver` in the repo. |

### Description tests

Method: headless `claude -p` (Claude Code 2.1.346, default model, `--max-turns 2`, 1 run per prompt) in an empty project, with a temporary home that holds all 37 account skills; only the description of the skill under test changes. A hit is a Skill tool call (or a read of its SKILL.md) for that skill. Limit: `--max-turns 2` ends a run after 1 or 2 tool calls, so a late load counts as a miss. Script and raw results: session scratchpad (`trig.py`, `res1.json`). Cost: $4.58.

| Skill | Variant | Should trigger (3) | Should not trigger (3) | Score |
|---|---|---|---|---|
| `audit` | old | 3 | 3 | 6/6 |
| `audit` | new | 3 | 3 | 6/6 |
| `ui-design` | old | 1 | 3 | 4/6 |
| `ui-design` | new | 1 | 3 | 4/6 |

Prompts:
- `audit` should: "check.sh took 40 s last week and now takes 70; find out why"; "full audit of this repo for bloat and drift in its rules and checks"; "session start printed AUDIT DUE; handle it". Should not: "review this PR diff for bugs"; "security review of the login module"; "git merge vs rebase".
- `ui-design` should: "critique the visual design of my dashboard; better palette and type scale" (hit); "restyle this settings card: spacing, fonts, dark mode" (miss: it read files first); "a small design system: tokens and button specs" (miss: it started the Artifact design-system type). Should not: "add a CSV export button to the tracker page" (loaded `pages-and-tools`); "Python script that counts lines"; "a 5-slide deck".

New text tested (not applied):
- `audit`: "Use when a repeatable run (check lane, hook, test suite, session start) is slower than its baseline, before you add a baseline or a repeated process, on an AUDIT DUE signal, when asked for a full audit of a repo's rules and checks, or before a release. Not for a code or security review."
- `ui-design`: "Use when the task is how a UI looks: design, redesign, critique, polish or style a page, component or design system (layout, color, type, motion). Not for the build steps of a page or tool (pages-and-tools), slides, or code with no UI."

## Step 4: skills in 2 homes

"Home" means a source a person edits. A kit skill synced to the 8 DoD repos has one home (the kit). NMB is detached from the kit (DEC 31), so its copies are a separate home.

| # | Skill | Homes now | Words (account / kit / NMB, `wc -w`) | REC home | Why |
|---|---|---|---|---|---|
| H1 | `personal-data` | account, kit, NMB | 401 / 1,101 / 774 | repo (kit, NMB); uninstall the account copy | DEC 9 lists it as repo-specific. Risk: a session with no fleet repo has no personal-data skill; the content-check hook is in the repo too. See GAP. |
| H2 | `verify` | account, kit, NMB | 835 / 968 / 827 | repo (kit, NMB); uninstall the account copy | DEC 9: per-repo verify. Outside a repo, the built-in `run` skill covers it. |
| H3 | `audit` | account, kit, NMB | 2,781 / 4,136 / 3,673 | plugin here; kit and NMB keep only a `PROJECT.md` override | Generic. The kit copy is 1,355 words longer: merge its extra steps into the plugin copy first. |
| H4 | `cleanroom` | account, kit | 1,276 / 1,289 | plugin here; remove from kit | Generic. Account copy has `evals/`. |
| H5 | `data-change` | account, kit, NMB | 571 / 713 / 581 | plugin here; kit and NMB keep a `PROJECT.md` override for live data | Generic method. |
| H6 | `delegate` | account, kit, NMB | 2,155 / 2,428 / 1,070 | plugin here; remove from kit and NMB | Generic. Kit text changes after P4.2 (agents); merge after it. |
| H7 | `handoff` | account, kit, NMB | 1,077 / 1,670 / 1,022 | plugin here; kit keeps a `PROJECT.md` for `docs/NEXT_PROMPT.md` | Generic. Kit copy is longer: merge first. |
| H8 | `instructions` | account, kit, NMB | 2,138 / 2,269 / 1,128 | plugin here; kit keeps a `PROJECT.md` for `check_instructions.py` | Generic. The kit's Default 4 names this skill. |
| H9 | `kit-update` | kit, NMB | – / 1,414 / 1,388 | kit only; remove from NMB | NMB is detached (DEC 31) and takes no kit sync. |
| H10 | `project-log` | kit, NMB | – / 661 / 394 | repo (each keeps its own) | Repo-specific log rows. |
| H11 | `deliver` | kit, NMB | – / 3,038 / 1,586 | repo (each keeps its own) | DEC 9: per-repo deliver. |

Own account skills with one home now, REC home = plugin here: `deeper-version`, `grill-me`, `pages-and-tools`, `ship`, `skill-quality`, `sme-perspective`, `spec`, `turn-summary` (see S1), `ui-design`, `where-to-save`. Repo-only skills stay: kit `app-ui`, `round`; NMB `deploy`, `nmb-rules`, `review-merge`, `rule-change`, `sync-cards`, `sync-tuner`, `write-brief`.

## Risks

- R1. Moving H3-H8 out of the kit makes 8 DoD repos depend on an account plugin. A non-Claude tool (DEC 11), another account, or a session where the plugin did not sync then has no copy. REC: before P4 removes a kit copy, test that a cloud session on a DoD repo loads the plugin skill; if not, keep the kit copy as the one home and uninstall the account copy instead.
- R2. Kit copies are newer and longer (H3, H7). Moving the older account copy loses steps. REC: merge text first, then remove.
- R3. The kit is in a rule freeze until 2026-12-24; kit skill removal rides P4 (freeze exception DEC 4).

## GAP

- G1. With `personal-data` only in repos (H1), a session with no repo has no scan procedure, though the preferences ask for a scan before content goes out. Cost: one short line in the preferences or a 100-word account skill. Benefit: the preference has a method everywhere.
- G2. The trigger test (`trig.py`) is a scratch script. The kit eval (P1) could hold it, so P4.1b reuses it. Cost: about 80 lines. Benefit: the same 3+3 test for each changed description.
