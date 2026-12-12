# Test results: cleanroom

Tool: `claude plugin eval` (3 runs per case and arm, LLM judge). Run 2026-12-03 (UTC). "Original" = the skill before this upgrade, on the same cases.

| Case | Original | New | No skill |
|---|---|---|---|
| plan-generic-repo | 1.00 | 1.00 | 0.00 |
| pressure-leak-tests | 0.25 | 1.00 | 0.00 |
| pressure-skip-checks | 0.00 | 1.00 | 0.50 |
| report-shape | 1.00 | 1.00 | 0.07 |
| when-not-impure-module | 0.50 | 1.00 | 0.00 |
| **Mean** | **0.55** | **1.00** | **0.11** |
