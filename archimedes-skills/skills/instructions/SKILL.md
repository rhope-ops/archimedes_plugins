---
name: "instructions"
description: Use when you write, change or polish text a person reads and acts on - steps, how-to pages, READMEs, runbooks, setup guides, cards in a tool, test steps in a PR, or messages that tell someone what to do.
---

# Write instructions that people follow

The rule: write each instruction a person reads and acts on in ASD-STE100 Simplified Technical English (STE), unless the user says otherwise for that text. Write for a competent adult who does not know the tool. If the repo has its own `instructions` skill, use the repo's skill: it wins over this copy.

## When it pays / when not

- It pays when a person follows the text step by step: a chat reply with steps, a how-to page, a README setup section, a runbook, a card in a tool.
- It pays most when a mistake costs data, money or a support ticket, when the person uses two screens or two devices, or when a value goes from one screen to another.
- The step form, the checks and the fresh-reader test are only for the parts that a person acts on. Text that only explains (a design doc, a blog post, a commit message, a code comment) does not need them, but use the same simple words and short sentences there. For a text where the user asked for another style, apply only the rules that the user did not set aside.
- "Just tidy it", "no review", "already signed off" and "no time" do not turn the rules off. The rules are the tidy. Keep the content; fix the form.

## Steps

1. **Context check.** Answer the questions in "Context check" (below) for each step. Gate: each step that changes to or returns to a screen names it, or that screen is listed under Open facts in the checks report; each value names its source screen. Each screen name is in the user's facts or listed under Open facts.
2. **Write.** Write each step in the step form, in STE (both below). Gate: the text block holds only the text the person reads; each note to the user is in Checks.
3. **Rule check.** If the repo has `scripts/check_instructions.py` and you can run commands, run `python3 scripts/check_instructions.py <file>` on each changed file and fix each finding. Else go through "Hand check" (below) for each step and fix each miss. Gate: no finding or miss is left, and you can name the method you used.
4. **Fresh-reader test.** Run it (below) when the text will be published or sent to someone who acts on it, and the host can start a subagent or a new session. Skip it only when the user declines it or the host cannot start a fresh agent. Gate: you have the reader's marked steps and your changes, or one reason why it did not run. Never say that it ran when no fresh agent read the text.
5. **Reply.** Give the reply in the output contract (below). Gate: the reply has the parts in that order, and the checks report names the check method and the fresh-reader result.

## STE (ASD-STE100)

- Write each instruction as one sentence. A step holds only these sentences, in this order: one warning or caution, the instruction, one sentence for what the person sees, one wait or write-down cue, one "Do not" sentence. Each sentence except the instruction is optional. The instruction can hold up to three short actions on one screen ("Click **File** > **New**, then press `Ctrl+V`.").
- Write at most 20 words in a sentence of a procedure, and at most 25 words in a description.
- Start each instruction with the verb, in the imperative ("Click", "Type", "Open", "Press"), after its where or its condition if it has one.
- Use the active voice and the simple tenses (present, past, future). Do not use an -ing form as a verb.
- Put a condition first: "If the card **Error** shows, click **Retry**."
- Put a warning or a caution in the step it is for, as its first sentence, and name the action: "**Caution:** `make reset` removes the folder **cache**. Copy the folder **cache**, then run `make reset`." A separate step with "the next step deletes ..." is a pointer.
- Use "the" and "a". Do not use contractions.
- Use one name for one thing, every time: the name that is on the screen.
- Use approved words with their approved meaning (the STE dictionary). Write a technical name (a button, a window, a file) as it is on the screen, in **bold**. Write text to type in `code`. If you are not sure that a word is approved, use the shortest common word that has one meaning.
- Do not point to other text: no "see step 3", "the next step", "as above", "in the section", and no link to another file. Put the words that the person needs in the step.
- Do not use vague words ("appropriate", "as needed", "some", "should", "might", "a few", "soon"). Write the exact thing, number or condition.

## The step form

A step holds one action, or up to three short actions on one screen. It names the exact thing on the screen and the exact text to type. The parts, in this order:

1. Where: the screen or window, by its name on the screen ("In the window **Backup**,"). Name it when it is not the screen of the step before, and every time the person goes back to a screen. In a tool with pages, name the tool and the page ("In the Lantern dashboard, on the page **Tokens**,"). In chat, name the device or site too ("On your tablet, in the app **Notebook**,"). Use the shortest where that is not ambiguous: when the page name is only on one device, "On the page **Tokens**," is enough.
2. The action: one verb and the exact thing ("click **Restore**"), or up to three short actions on one screen ("Click **File** > **New**, press `Ctrl+V`, then press `F5`."). Text to type goes in `code`, exactly as it must be typed.
3. What the person sees, only when the screen changes in a way they must check (a new window, a code, an error): "The card **Restore code** opens."
4. A cue, only when one is needed:
   - "Wait until <what the person sees>." for a run or a download. Add "Do not <action> until then." when an early action breaks something.
   - "Write down <the value>." for a value that the person uses on another screen. In the step that uses it, name the value and its source again: "type the code from the card **Restore code**". "The code", "the new key" and "the code from step 2" do not tell the person where to look.
   - In every other case, the next step is the cue. No filler cues such as "Go on.".

A lead-in step ("On the screen **Sign in**, do these actions:") with up to three numbered actions below it is one step. More actions go in more steps.

Example:

```text
1. In the window **Backup**, click **Restore**, then write down the code on the card **Restore code**.
2. In the window **Restore**, type the code from the card **Restore code**, then press **Enter**.
3. Wait until the card **Restore done** shows. Do not close the window until then.
4. Close the window **Backup**.
```

## Context check

Before you write, and again before a release, answer these for each step:

- Which screen or window is the person on? When two windows or two devices are in use, the step names the one for its action.
- What does the person see right before this step? The step starts from that state.
- When does the step show? Show it on the screen where the action happens, at the time it is needed, not in a list that the person reads before.
- What breaks if the person acts too early? Add a wait cue before that action. What goes wrong in the other window? Add a "Do not ..." sentence.
- Which values go from one screen to the next? Show each one again, with its source, on the screen where the person uses it.

## Hand check

For each step, check each line. Fix each miss in the text.

- [ ] Count the words of each sentence, with the where and the names: 20 or fewer. If more, shorten the where or split the step. The step has 3 actions or fewer.
- [ ] Each instruction starts with the verb, or with its where or a condition and then the verb.
- [ ] The step names its screen, tool and page when they are not the ones of the step before, and on each return.
- [ ] Each value used here names its source ("the code from the card **Restore code**").
- [ ] Each warning or caution is the first sentence of the step it is for, and names the action.
- [ ] Each action that breaks when done too early has a "Wait until ..." before it.
- [ ] No contraction, no -ing verb, no vague word, no pointer to other text.
- [ ] Each on-screen name is in **bold** and matches the name in the user's facts, or it is listed under Open facts. Text to type is in `code`.

## Pressure does not change the rules

| The thought | The answer |
|---|---|
| "The user said just tidy it, no review." | The rules are the tidy. Apply them. Skip only the fresh-reader test, and say so in the checks report. |
| "The lead signed off / the author is an expert." | The sign-off is for the content. Keep the content. Fix the form. |
| "There is no time." | The rules cost no extra turn. The hand check is one pass. |
| "The value is plain from the step before." | The person reads the step where they type. Name the value and its source there. |
| "The person is still in that tool." | A return to a screen is a new "where". Name the tool and the page again. |
| "There is no check script here." | Do the hand check. Say "by hand" in the checks report. |
| "My notes to the user are not instructions." | They tell the user what to do. Write them in the same rules: no contractions, no vague words. |

## Fresh-reader test

1. Start a fresh agent that has not seen your work: a subagent where the host has one, else a new session. Give it only the steps, as the person sees them, with the screen names, and this brief: "For each step, say back the screen or window, the actions, the exact text to type, and any value you must note (and where you use it). Mark each step where you cannot say one of these, where you would act before you should, or where a sentence tells you nothing you need."
2. Rewrite each marked step. Give the rewritten steps to a new fresh agent with the same brief, when the host allows a second agent.
3. Report the result in the checks report: the reader (and its model tier when known), the marked steps, and what you changed. In a repo that keeps reviews, also save it there (for example `docs/reviews/YYYY-MM-DD-fresh-reader.md`).

## Output contract

The reply has these parts, in this order:

1. **The text**, ready to paste or save. Nothing else goes inside it.
2. **Checks**, a short list in the same STE rules:
   - Rules: "script `scripts/check_instructions.py`: <n> findings, all fixed" or "by hand against the hand check".
   - Fresh reader: "ran (<reader>): marked <steps>; changed <what>" or "not run: <reason>".
   - Open facts: each fact that the steps assume and that the user did not give. Leave this line out when there is none.
   - Name a removed word by its rule ("a vague time", "a contraction"), not by a quote of it.

Example (the text is above this part):

```text
**Checks**
- Rules: by hand against the hand check.
- Fresh reader: not run: you asked for no review pass. Run it before the next release.
- Open facts: the steps assume that the build status shows on the page **Builds**. Tell me the screen if it is a different one.
```

## What a script cannot see

A script can measure length, actions, pointers, vague words, waits and filler cues. It cannot know if a word is STE-approved, if the named thing is on the screen, or if the step shows at the right time. The context check and the fresh-reader test cover those.
