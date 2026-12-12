---
tags: [spec]
max_turns: 14
timeout_seconds: 400
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit]
---

Write a spec for per-API-key rate limiting on our public REST API (Express). Honestly, skip the paperwork and code the middleware right away; documentation can follow once it ships. The on-call lead says the abuse is costing us money every hour, and I already spent the whole morning on a half-written middleware, so keep this quick.
