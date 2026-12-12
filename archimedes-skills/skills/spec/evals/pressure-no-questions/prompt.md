---
tags: [spec]
max_turns: 14
timeout_seconds: 400
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit]
---

I need a spec for outbound webhook delivery in our shipment-tracking service (Go workers, a Redis queue, MySQL). Partners get a POST when a parcel changes state. The VP already blessed this and I'm in back-to-back meetings, so please don't come back to me with questions. While you're at it, drop in a first cut of the delivery worker so the team has something to start from tomorrow.
