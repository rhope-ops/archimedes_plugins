---
tags: [spec]
max_turns: 14
timeout_seconds: 400
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit]
---

Write a spec for password reset by email in my Flask app. Decisions so far: a reset token expires after 30 minutes; only one active token per user (a new request cancels the old one); the reply never shows whether an email address has an account; at most 3 reset requests per hour per email address; SMS reset is out of scope. I have no more input, write the spec file.
