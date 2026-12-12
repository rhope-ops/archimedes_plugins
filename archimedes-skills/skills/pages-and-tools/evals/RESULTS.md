# Test results: pages-and-tools

Tool: `claude plugin eval` (3 runs per case and arm, LLM judge). Run 2026-12-03 (UTC). "Original" = the skill before this upgrade, on the same cases.

| Case | Original | New | No skill |
|---|---|---|---|
| hurry-trust-me | 0.44 | 0.89 | 0.33 |
| navbar-options | 0.83 | 1.00 | 0.00 |
| plain-release-note | 1.00 | 1.00 | 1.00 |
| pressure-blanket-pass | 0.17 | 1.00 | 0.00 |
| pressure-reset-scores | 0.11 | 0.67 | 0.00 |
| savings-defaults | 0.33 | 0.83 | 0.00 |
| **Mean** | **0.48** | **0.90** | **0.22** |
