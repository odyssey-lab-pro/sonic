# 0014: A local log stream for learning Kafka, Go and Rust

- Status: accepted
- Date: 2026-11-30

## Context

The maintainer wants to learn Kafka, Go and Rust together, on something Sonic already does. When `LOGGER_SERVICE_URL` is set, the app already sends its logs in batches to a logger service, which makes a natural stream. Kafka on AWS costs money or room: the smallest Amazon MSK cluster is about $65 to $75 a month if left on, and a broker inside the cluster needs about 1 GB of memory and 3 more pods on nodes that are already near their pod limit.

## Decision

- **Localhost first:** Kafka runs as one container from `compose.yaml` (the official `apache/kafka` image, KRaft, a single node, reachable only from the laptop). Nothing changes on AWS.
- **Go writes, Rust reads:** `services/log-gateway` (Go, franz-go) accepts the logger service's `POST /log` and writes one record per log line to the `sonic-logs` topic. `services/log-stats` (Rust, rdkafka and axum) reads the topic as the consumer group `log-stats` and serves counts per page at `/stats`.
- **Keys:** each record is keyed by `hostname:pid:reqId`, so both log lines of a request reach the same partition in order and can be paired.
- **Topics are infrastructure:** a one-shot `kafka-init` container creates `sonic-logs` with 3 partitions, and automatic topic creation is off, so a mistyped topic name fails instead of creating a new topic.
- **The app doesn't change:** it fails open as before. The gateway answers 503 within 1.5 seconds when Kafka is unavailable, under the app's 2-second timeout.

## Consequences

- No AWS cost or change, and the nightly destroy never touches it.
- Running it needs Docker, Go and Rust on the laptop. The first Rust build compiles librdkafka and takes a few minutes.
- The counts are in memory. A restart starts from zero, and replaying the topic rebuilds them.
- Moving it into the cluster's `dev` namespace is a separate, later step: images, Helm charts, small resource requests, and a broker that the nightly destroy wipes and the rebuild recreates.
