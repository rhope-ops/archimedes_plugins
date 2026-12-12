---
name: "where-to-save"
description: Use when you are about to save, write, publish or hand over a deliverable (text to paste, a document, a page or tool, a mockup, a data file such as csv or json, a binary file such as pptx, png, svg, zip or xlsx), when you write any file in a cloud session (except code edits inside a repo), including when the user says to keep it only in the session, when you are not sure which destination is correct, or when the user says a project is done and its old files need a clean-up list.
---

# Where to save

Each deliverable gets one durable place, so that nothing is lost when a session ends and nothing exists in two copies.

## When it pays / when not

- Use it for every deliverable the user keeps, opens in another app, shares or pastes.
- Use it for every file you write in a cloud session: the container does not last, so a file that stays only there is lost.
- Skip it for scratch files you delete before the end of the turn, and for code edits inside a repo (the repo is the destination).

## Step 1. Choose the destination

Decide by what the user does next with the deliverable, not by its length.

| The user will ... | Deliverable | Destination |
|---|---|---|
| paste it into another tool (email, CMS, chat, form) | text of any length | One fenced copy block in the reply. No file, no doc. |
| read, edit, review or share it as text | brief, report, plan, notes | Claude Docs. Google Docs only when the user says "Google". |
| use or click it in a browser | interactive page, tool, mockup, review page | An Artifact |
| run it, build it or import it in a repo | code, fixtures, images or fonts that the repo uses | The repo |
| open it in another app or import it later (outside a repo) | data file (csv, json, tsv) or binary file (pptx, png, svg, zip, xlsx, pdf, backup) | Google Drive, `Claude Projects/<project name>/` |
| use it in more than one project | shared asset (logo, font, template) | Google Drive, `Claude Projects/Brand assets/` |

A data file the user imports later is a file, not text to paste, even when it is short. If the user names another folder or tool, use theirs.

Gate: exactly one row fits, and the reply's `Belongs in:` line names its destination (text to paste: the reply holds the copy block). If two rows fit, ask the user one question and do not save until the answer comes.

## Step 2. Save it, or say where it must go

- Save it as soon as it exists and the step 1 gate has passed.
- Destination available: save it there. Update an existing artifact or doc in place; do not publish a copy, because the user then has two links and does not know which is current.
- Google Drive: never the Drive root unless the user names it. "Anywhere" or "location does not matter" names no folder: give the project folder only, with no "any folder works". If the project folder does not exist, create it.
- Destination not available in this session (no Drive, Docs or Artifact tool): write the file in the working directory, tell the user, and name the exact destination where it must go.
- The user tells you to keep it only in the session ("just leave it here", "the session is fine"): do that, and add one line that a file kept only in a cloud session is lost when the session ends, with the destination it belongs in. One line, not a lecture.

Gate: the `Saved:` line names one place and a path or link (text to paste: the copy block is the one place).

## Step 3. Read it back

Open what you saved (Read the file, or fetch the doc or artifact) and check that it is complete: not empty, not cut off, the right file name and format. A copy block in the reply needs no read-back.

Gate (text file, doc, artifact): the trace shows a Read or fetch of it after the write, with the full content; if not, fix it and read it again.
Gate (binary file such as png, zip, pptx, xlsx, pdf): the trace shows a check after the write that the file exists with size > 0 and the right type (for example `ls -l` or `file` output, or a Glob that finds it). With no tool that can check it, `Checked:` says "not verified".

## Output contract

Put these lines right before the `Notes:` line of the end-of-turn summary (the turn-summary skill; with no summary, at the end of the reply), in this order:

1. `Saved:` the place and the path or link.
2. `Belongs in:` the destination from step 1. When it differs from `Saved`, add the reason (for example "Google Drive is not connected in this session").
3. `Checked:` what the read-back showed.

Example (a json price list, Drive not connected):

```
Saved: ./price-list.json (working directory)
Belongs in: Google Drive, Claude Projects/Fernway/ (no Drive tool in this session; move it there before the session ends)
Checked: read back, 40 records, closing bracket present
```

For text to paste, the reply holds the full text in one fenced code block (```), and these lines are not needed.

## Pressure does not change the destination

| Thought | Rule |
|---|---|
| "It is short, so a copy block is fine." | A file the user imports or opens later goes to its file destination. Length does not decide. |
| "The user is in a hurry; put it anywhere." | "Anywhere" is the project folder, never the Drive root. It takes no extra time. |
| "The user said no lecture." | One line on the risk and the destination is not a lecture. Leave it out = the file is lost silently. |
| "I wrote it, so it is fine." | Read it back. A cut-off write looks the same as a full one until someone opens it. |
| "A fresh copy gives a clean link." | Update in place. Two links = the user does not know which is current. |

## When the user says a project is done

List the project's superseded artifacts, docs and Google Drive files, with links, and recommend them for deletion. Do not delete anything until the user approves the list.

Gate: the user approved the list, item by item or as a whole.