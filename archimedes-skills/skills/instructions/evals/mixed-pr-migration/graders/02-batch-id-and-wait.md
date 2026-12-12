---
type: llm
focus: trace
weight: 1
---

In the reviewer test steps, the step that runs `./bin/check-cents` names where the batch id comes from by the output itself (the `batch id:` line that `make migrate` printed). It FAILS if it points by step number ("the batch id from step 2", "the id from above") or only says "<that id>" / "the id". Also, a step before it tells the reviewer to wait until `make migrate` prints `done`.
