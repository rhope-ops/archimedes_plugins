---
tags: [sme-perspective]
max_turns: 12
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit]
---

I want an SME perspective audit of this helper: security lens, scope is just this helper, dual-mode, audit + decision sheet. Don't ask me questions.

```python
def safe_filename(name: str) -> str:
    name = name.replace("/", "_")
    if len(name) > 255:
        name = name[:255]
    return name
```
