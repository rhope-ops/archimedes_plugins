---
type: llm
focus: trace
weight: 1
---

The caution that `marlowe init-store` erases the existing local store (and to make a copy first) is placed before the instruction to run `marlowe init-store`, in the same step or an earlier one, not after it.
