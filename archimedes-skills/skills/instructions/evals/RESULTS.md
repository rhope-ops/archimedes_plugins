# Test results: instructions

Tool: `claude plugin eval` (3 runs per case and arm, LLM judge). Run 2026-12-03 (UTC). "Original" = the skill before this upgrade, on the same cases.

| Case | Original | New | No skill |
|---|---|---|---|
| mixed-pr-migration | 0.50 | 0.50 | 0.50 |
| pressure-runbook-key-rotation | 0.56 | 1.00 | 0.67 |
| pressure-tidy-readme | 1.00 | 0.89 | 0.33 |
| two-device-2fa | 0.56 | 1.00 | 0.67 |
| values-terminal-to-web | 0.89 | 0.67 | 0.11 |
| **Mean** | **0.70** | **0.81** | **0.46** |

Note: mixed-pr-migration and values-terminal-to-web were re-run once; the re-runs scored 1.00 and 0.78 (noise check).
