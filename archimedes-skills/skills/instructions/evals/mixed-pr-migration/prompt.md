---
tags: [instructions]
max_turns: 10
timeout_seconds: 400
allowed_tools: [Read, Glob, Grep, Skill]
---

Write the PR description for my change. It moves the `invoices.amount` column in the Pinecrest billing service from float to integer cents, because float rounding left some totals off by one cent. It adds migration 0042, which converts rows in batches and writes the batch id to a new table `migration_log`. Include how reviewers test it locally: run `make db-up`, then `make migrate`, which prints a line like `batch id: 7f3a9c` and takes about 2 minutes on the seed data (it prints `done` at the end). Then run `./bin/check-cents --batch <that id>`, which must print `0 mismatches`. If you run check-cents before migrate prints done, it reports false mismatches. Just the PR text, please.
