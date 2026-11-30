# 0009: Nightly destroy job

- Status: accepted (schedule not yet enabled)
- Date: 2026-11-29

## Context

An idle environment costs about $0.20 an hour, and destroying it by hand is easy to forget.

## Decision

- **The job:** a CodeBuild project, started by EventBridge Scheduler at 1:00 AM in `America/Chicago`. It sets a fresh final-snapshot name, then runs `terraform destroy` on the main stack.
- **Its own stack:** it lives in `terraform/nightly/`, with its own state, so it can never destroy itself.
- **Its permissions:** its IAM role is scoped by name and explicitly denied any change to the nightly stack.
- **Safety nets:**
  - a failed build emails through SNS;
  - a date marker in the state bucket skips nights;
  - the schedule ships disabled.

## Consequences

- Overnight cost drops to snapshots, plus a few dollars a month for builds.
- Each morning starts with a rebuild, and that brings a new database secret ARN (see [0010](0010-rds-snapshot-rebuilds.md)).
- Before enabling it, its role needs a cluster access entry, the stack needs the matching `depends_on`, and the test runs must pass.
- A destroy that fails part-way is retried the next night, and the failure email goes out each time.
