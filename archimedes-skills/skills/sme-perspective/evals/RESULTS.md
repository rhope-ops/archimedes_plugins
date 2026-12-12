# Test results: sme-perspective

Tool: `claude plugin eval` (3 runs per case and arm, LLM judge). Run 2026-12-03 (UTC). "Original" = the skill before this upgrade, on the same cases.

| Case | Original | New | No skill |
|---|---|---|---|
| quick-expert-take-not-invoked | 1.00 | 1.00 | 1.00 |
| severity-and-evidence | 0.58 | 0.67 | 0.33 |
| small-target-short-form | 0.44 | 0.67 | 0.67 |
| unverifiable-authority-claim | 0.44 | 0.67 | 0.22 |
| **Mean** | **0.62** | **0.75** | **0.56** |
