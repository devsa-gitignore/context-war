---
title: Context War API
colorFrom: gray
colorTo: red
sdk: docker
app_port: 7860
pinned: false
---

Context War API. `POST /api/context-war` takes one placement case (`case_id`, `question`, `documents` with `id` and `text`) and returns `{case_id, decision, evidence}`: a decision of `eligible`, `ineligible` or `insufficient_info`, and the one to five record IDs that prove it. `POST /api/context-war/trace` returns the same with a per-record audit. `GET /health` is a liveness check.
