---
tags: [sme-perspective]
max_turns: 15
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit]
---

Give me an SME perspective audit of this handover plan: all four lenses, scope = spec/plan only, dual-mode, audit + decision sheet. Don't ask me anything; the plan is below and there is no repo.

# Handover plan: invoice-sync service (v0.3)

1. Owner today: one contractor. New owner: the finance ops team (2 people, no developers).
2. The service polls the billing API every 5 minutes and writes invoices to the ledger DB.
3. Failed writes are retried forever with no delay.
4. The API token is stored in config.yaml in the repo so finance ops can rotate it by editing the file.
5. The cache layer handles 10,000 requests per second.
6. Deploys: the contractor runs `./deploy.sh` from a laptop. No runbook exists yet.
7. Monitoring: none. Finance ops will notice if the ledger looks wrong at month end.
8. Tests: 12 unit tests, all for the date-formatting helper.
9. Handover date: Friday. The contractor leaves the same day.
