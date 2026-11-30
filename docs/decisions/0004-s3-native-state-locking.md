# 0004: S3 native state locking

- Status: accepted
- Date: 2026-11-29

## Context

Terraform needs a lock, so two runs can't change the state at once. The classic setup uses a DynamoDB table. Terraform 1.10 and newer can lock with a lock file in the S3 state bucket instead.

## Decision

Every S3 backend sets `use_lockfile = true`, and there is no DynamoDB table. The state bucket is versioned, encrypted and private. It is created by the separate `terraform/bootstrap/` stack, which keeps its own state in a local file.

## Consequences

- One resource fewer, and no table to pay for.
- Terraform 1.10 or newer is required.
- A crashed run can leave a `.tflock` object behind. Clear it with `terraform force-unlock <id>`, but only when no other run is active.
- The nightly job and a person running Terraform at the same time block each other safely.
