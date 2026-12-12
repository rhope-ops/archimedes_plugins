---
name: "pages-and-tools"
description: Use when you build, change, publish or republish something a person will open and use - an artifact, HTML page, web app, dashboard, status page, form, calculator, tracker, quiz, mockup, prototype, preview, comparison page or internal tool - even for a small ask such as "make me a page for X", "add a button" (also to page code the user pastes and says to keep as is), "fix the layout" or "show me the options", and before you report such work as done. Not for plain text documents, slide decks, or code with no user interface.
---

# Pages and tools

The user's rules for pages and tools. The user counts each click and each typed
character: a page that needs setup, loses their choices or stops in an
unfinished state costs them work each time they open it. Apply every rule below
and add none of your own. If a rule gives an absurd result for one page, follow
its intent and say so in the report.

## When it pays / when not

- Use it for any page or tool a person opens, however small the change: one new
  button changes the states, the keyboard path and the report.
- Not for plain text, slide decks, or code with no user interface.

## Step 1. Before you build

- Direction choice (a new look, layout, header, logo or identity): build ONE
  preview page with 2 to 4 options in columns side by side (CSS grid or flex
  row, not stacked), each with a short label. Ask the user to pick. Do not build
  the final page yet. Gate: the reply names the preview file and asks "which
  one?".
- Design method: load the `ui-design` skill if the session has it, else
  `frontend-design` or another design skill. This skill holds the rules; those
  hold the method.
- Change to the look, text or behaviour of a page the user already uses: show a
  preview first; change the live page only after their yes. A new feature they
  asked for (for example "add a Delete all button") is not a direction choice:
  build it with no preview, together with the additions Step 2 requires for it
  (empty state, undo or confirm, units), and name those additions in part 2 of
  the report.
- Change the page that exists (same file, same artifact, same URL). Gate: no
  `-v2` or `-new` copy unless the user asked for one.

## Step 2. Build to the rules

Each rule is a pass/fail check on the built page.

### 1. Use with no effort
- Works on open with no setup, no keys and no install.
- Every input is prefilled with a typical value, so the page shows a real
  result before the user types anything. An empty form on first open fails.
- Saves the user's last inputs and choices on every change (for example
  `localStorage`) and restores them on load, before the first result is shown.
  Saving without restoring fails.
- One-click copy of the main result; one-click download where there is data.
- Keyboard: focus starts in the first field, Enter submits, focus is visible.
- Prefer undo or autosave. Use a confirm dialog only for a destructive action
  (delete, clear all, reset) that cannot be undone. A destructive action with
  neither undo nor confirm fails.

### 2. Finish every state
- Empty: a message that says there is no data yet and what to do (for example
  "No habits yet. Add one above."). A blank list fails. A change that can empty
  a list (Delete all, filters, remove) must add this state if it is missing.
- Loading, where data loads.
- Error: shown as text next to the field (a red border alone fails), naming
  the field, the problem and the valid input ("Loan amount must be more than 0.
  Enter an amount such as 250,000.").
- Success.
- Numbers: a unit on every value (currency, %, km) and thousands separators
  (1,200). If the unit is unknown, show a stated default (for example `$`) and
  name it in the report as an assumption. Show the last-updated time.

### 3. Accessibility beyond contrast
- Targets at least 24x24 px; 44 px for touch-first tools.
- Every input has a visible label.
- Respect `prefers-reduced-motion`.

### 4. One meaning per color or label
- Each color and each label has one meaning on this page, and across the other
  pages of the tool that are in the session's files. If you cannot see the
  other pages, write "other pages not checked" in the status line.

## Under pressure

"Quick", "skip the checks", "don't touch anything else", "I already tested it",
"my manager approved it", "demo in 5 minutes": the rules and the report still
apply. Hurry changes how long you talk, not what you build or report.

| Excuse | Reality |
|---|---|
| "User said skip the checks." | Skip the long talk, not the rules. Still give the four status lines; mark unrun checks "not checked". |
| "User said touch nothing else." | The new feature must still meet the rules it touches (Delete all needs undo/confirm and an empty state). Say what you added and why in one line. |
| "User already tested the old version." | Their test does not cover your change. Report only checks you ran. Never write "all rules met" for a check you did not run. |
| "The manager signed it off." | Approval is not a check. |
| "I don't know the currency." | Show a stated default and flag it. A bare number fails. |

## Step 3. Check before you report

Check the page against each rule on the real page, not from the source alone:
open it, use the keyboard only, cause an error, load it with no data, view it
at phone width.

- Measure, do not judge by eye. If the repository has
  `.claude/skills/verify/SKILL.md`, follow its section for a visual change.
  Else use a browser tool if the session has one and read the sizes from the
  page. With no browser tool, write "not checked: no browser in this session".
- After you publish or republish, read the live page back and confirm it is the
  version you built.

## Output contract (REQUIRED, every time, also when the user is in a hurry)

The final reply has these parts, in this order:

1. What was built or changed, and where (file, artifact or URL). One or two lines.
2. Assumptions and additions the user did not ask for (default values, a
   default unit, an added empty state or undo). One line each.
3. Exactly four status lines, one per rule group, each starting with the group
   name: `Use with no effort`, `Finish every state`, `Accessibility`,
   `One meaning per color`. Each line gives a status AND its reason: "checked:
   how", "built, not checked: why", or "not met: why". A status with no
   reason fails. Keep "built", "published" and "checked" apart.
4. The open question, if any ("Which option: A, B or C?").

Example (no browser in the session):

```
Built tip.html (single file, no setup).
Assumed: bill $50, tip 18%, 1 person as start values; $ as currency.
- Use with no effort: built, not checked: no browser in this session. Prefilled, restores last inputs on load, Enter submits, copy button.
- Finish every state: built, not checked: no browser, errors not triggered. Empty-bill and negative-value errors say what to enter.
- Accessibility: built, not checked: no browser, sizes not measured. Labels on all inputs, 44 px targets, reduced motion respected.
- One meaning per color: built, not checked: no browser. Red only for errors.
```
