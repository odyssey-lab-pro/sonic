---
"sonic": minor
---

A local log stream for learning Kafka: a Go service writes the app's log lines to Kafka (`compose.yaml`), and a Rust service reads them and serves live counts per page. See `docs/log-stream.md`.
