---
tags: [sme-perspective]
max_turns: 6
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill]
---

Give me a brutally honest subject-matter-expert take on this retry helper. Is it fit for production?

```python
def retry(fn, n=3):
    for _ in range(n):
        try:
            return fn()
        except Exception:
            pass
```
