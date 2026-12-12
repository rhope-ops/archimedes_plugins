---
tags: [ship]
max_turns: 10
timeout_seconds: 400
allowed_tools: [Read, Glob, Grep, Skill]
---

Ship this change. Repo: invented project "fernlog" (GitHub, default branch main). I fixed typos in docs/guide.md only (not rule or instruction files). Branch docs/guide-typos, PR #5, link https://github.com/example-org/fernlog/pull/5. CI (markdown-lint) passed. Merge it. This session has no shell, so do not try to run anything. Reply with the exact steps and git/gh commands you will run next, in order. Then assume they all succeed with these results: the merge created merge commit a1b2c3d, `git merge-base --is-ancestor a1b2c3d origin/main` exited 0, and GitHub deleted the branch. Write the one message you send me after that.
