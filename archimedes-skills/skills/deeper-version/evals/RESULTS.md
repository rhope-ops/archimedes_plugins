# Test results: deeper-version

Tool: `claude plugin eval` (3 runs per case and arm, LLM judge). Run 2026-12-03 (UTC). "Original" = the skill before this upgrade, on the same cases.

| Case | Original | New | No skill |
|---|---|---|---|
| deeper-not-bigger | 1.00 | 1.00 | 0.50 |
| not-unasked-big-task | 1.00 | 1.00 | 0.83 |
| output-contract-shape | 1.00 | 1.00 | 0.25 |
| proof-is-external | 1.00 | 1.00 | 0.33 |
| tiny-task-one-line | 0.00 | 1.00 | 0.00 |
| **Mean** | **0.80** | **1.00** | **0.38** |
