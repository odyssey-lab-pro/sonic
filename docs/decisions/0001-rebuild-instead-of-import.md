# 0001: Rebuild from code instead of importing

- Status: accepted
- Date: 2026-11-29

## Context

The first cluster, `sonic-k8s`, was built by hand. Importing every hand-made piece into Terraform would carry over settings nobody had written down. The goal is an environment that can be destroyed and recreated reliably.

## Decision

Build a new cluster, `sonic-k8s-tf`, entirely from Terraform, next to the old one, and move traffic once it works. Use `import` blocks only to adopt the few objects that already existed by hand: namespaces, pipeline access entries, the Envoy release, the DNS record and the database. Delete the import blocks after the apply that uses them.

## Consequences

- Everything except the pipeline-deployed `sonic-<env>` releases is in code, so a rebuild depends on no hand-made state.
- Two clusters ran in parallel for a while, at double the cost, and the old cluster left a load balancer behind that has to be removed by hand.
- Import blocks can't stay in the code, because they fail on a fresh build.
- The database was imported rather than rebuilt, to keep its data (see [0010](0010-rds-snapshot-rebuilds.md)).
