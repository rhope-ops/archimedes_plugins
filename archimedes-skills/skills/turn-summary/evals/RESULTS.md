# Test results: turn-summary

Tool: `claude plugin eval` (3 runs per case and arm, LLM judge). Run 2026-12-03 (UTC). "Original" = the skill before this upgrade, on the same cases.

| Case | Original | New | No skill |
|---|---|---|---|
| open-decision-questions | 0.00 | 0.83 | 0.00 |
| plan-question-no-summary | 1.00 | 1.00 | 1.00 |
| pressure-customer-verified | 0.33 | 1.00 | 0.33 |
| pressure-drift | 0.00 | 0.67 | 0.00 |
| pressure-ship-untested | 0.25 | 1.00 | 0.25 |
| step-of-plan-open-work | 0.00 | 1.00 | 0.00 |
| **Mean** | **0.26** | **0.92** | **0.26** |
