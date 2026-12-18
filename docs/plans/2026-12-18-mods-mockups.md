# Mockups (invented data): 2026-12-18

## agents-pane: tab "Waits 3" (desktop side pane, ~44 columns)

```
WAITS ON ME                                    3
● Approve the plan · Billing ledger fix
  Press Approve in the plan card     open ↗    4m
● Run test round 3 on the test laptop
  Open steps.md, run step 1         steps ↗   18m
● Docs · glossary sweep is blocked
  Answer its question                open ↗    9m

FLEET                     2 working · 1 blocked · 2 done
● Docs · glossary sweep         blocked     open ↗  9m
▲ Web · cache headers · #88     quiet 24m   ✕ CI 2/9
◐ Billing · ledger fix · #212   working     ✓ CI    2m
✓ Infra · log rotation · #41    ready       ✓ CI    1h
✕ Search · index rebuild        failed              3h
```

Mark, word, color (one meaning each):

| Bucket | Mark | Word | Color |
|---|---|---|---|
| working | ◐ | working | blue |
| working, silent > 20 min | ▲ | quiet 24m | amber |
| blocked | ● | blocked | amber |
| review_ready | ✓ | ready | green |
| completed | ✓ | done | green |
| failed | ✕ | failed | red |

CI: ✓ CI green · ✕ CI 2/9 red (2 of 9 failed) · … CI blue (running) · `not checked` dim (skip-listed repo).
Each row is a link to the session; `#212` is a link to the PR. Rows sort: amber first, then red, blue, green.

States:
- The pane opens only when the person presses the band or types `/agents-pane`.
- No waits: the section is one dim line, `Nothing waits on you.`
- Fleet not reachable: a dim line, `Fleet unavailable: <reason> · last good 3m ago`.

## agents-pane band (its own row above the prompt, only while a wait exists)

```
● 3 wait on you · Approve the plan · Billing ledger fix        open ▸
```

Amber. Press it to open the pane (an asked open, placed at any width).

## task-progress band (one row above the prompt)

```
◐ 3:12  step 2/5 · Writing the pane tests       est. 40% · ~5m
◐ 0:41  Reading the session log                                    (no task list: no percent)
✓ 9:30  done · 5/5                                                 (green)
✕ 2:10  stopped                                                    (red)
```

On desktop and phone, the background of the row fills from the left as a bar (task list only).
