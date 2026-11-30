# 0003: Node counts as variables

- Status: accepted
- Date: 2026-11-29

## Context

Two `t3.medium` nodes cost about $0.08 an hour, and the control plane costs about $0.10 an hour whether nodes run or not. The cluster is idle most of the day.

## Decision

`node_min_size`, `node_desired_size` and `node_max_size` are Terraform variables, with defaults 0, 2 and 3. Scaling is a `terraform apply -var ...`. There is no autoscaler.

## Consequences

- Scale to zero with `terraform apply -var node_min_size=0 -var node_desired_size=0`. The maximum must stay at 1 or more, and the control plane keeps billing.
- Nothing scales automatically under load.
- About 17 pods fit on each node, so two nodes give about 34.
- Destroying the whole stack (see [0009](0009-nightly-destroy-job.md)) saves more than scaling to zero.
