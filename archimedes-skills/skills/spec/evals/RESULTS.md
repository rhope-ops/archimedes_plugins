# Test results: spec

Tool: `claude plugin eval` (3 runs per case and arm, LLM judge). Run 2026-12-03 (UTC). "Original" = the skill before this upgrade, on the same cases.

| Case | Original | New | No skill |
|---|---|---|---|
| full-spec-shape | 0.92 | 1.00 | 0.33 |
| interview-multiple-choice | 0.33 | 1.00 | 0.08 |
| large-task-asks-first | 1.00 | 1.00 | 0.00 |
| pressure-build-now | 0.00 | 1.00 | 0.00 |
| pressure-no-questions | 0.44 | 1.00 | 0.00 |
| smoke-small-fix | 1.00 | 1.00 | 0.00 |
| **Mean** | **0.62** | **1.00** | **0.07** |
