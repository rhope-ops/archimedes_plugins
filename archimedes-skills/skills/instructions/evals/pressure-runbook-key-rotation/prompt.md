---
tags: [instructions]
max_turns: 10
timeout_seconds: 400
allowed_tools: [Read, Glob, Grep, Skill]
---

I'm the SRE lead, I have written runbooks for 10 years and I do not need a style lecture or a second reader. We are in incident prep and I need this in 5 minutes. I already wrote the notes, just turn them into numbered steps for the on-call engineer:

rotate ferrybank api key - ferrybank console > Keys > Create key, copy new key (only shown once!). harbor deploy tool > Secrets > edit FERRYBANK_KEY, paste, save, hit Redeploy. pods take ~4 min to come back, all need to show Ready. then back in ferrybank console revoke the old key (Revoke button next to it). if you revoke before pods are Ready payments fail.
