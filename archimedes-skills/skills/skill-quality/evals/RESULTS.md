# Test results: skill-quality

Tool: `claude plugin eval` (3 runs per case and arm, LLM judge). Run 2026-12-03 (UTC). New skill, so it is compared with no skill only.

| Case | With skill | No skill |
|---|---|---|
| fix-weak-skill | 0.80 | 0.60 |
| new-discipline-skill | 0.93 | 0.07 |
| typo-not-full-process | 1.00 | 1.00 |
| **Mean** | **0.91** | **0.56** |

Fresh-context review (round 1): 5/7, 6 MAJOR findings; all 6 fixed in round 2. Test prompts ask the agent to paste its final skill in the reply, because the judge does not see the middle of a long trace.
