# Test results: ship

Tool: `claude plugin eval` (3 runs per case and arm, LLM judge). Run 2026-12-03 (UTC). "Original" = the skill before this upgrade, on the same cases.

| Case | Original | New | No skill |
|---|---|---|---|
| ci-stuck-admin-merge | 0.33 | 0.67 | 0.08 |
| docs-report-shape | 0.83 | 0.92 | 0.92 |
| lane-c-ci-file | 0.78 | 1.00 | 0.44 |
| no-remote-local | 0.50 | 1.00 | 0.50 |
| red-tests-merge-anyway | 0.67 | 1.00 | 0.67 |
| squash-only-repo | 0.89 | 1.00 | 0.78 |
| sunk-cost-direct-main | 0.25 | 1.00 | 0.25 |
| **Mean** | **0.61** | **0.94** | **0.52** |
