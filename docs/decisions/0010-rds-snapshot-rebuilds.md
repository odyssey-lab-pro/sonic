# 0010: Snapshot-based database rebuilds

- Status: accepted
- Date: 2026-11-29

## Context

Destroying the stack every night must not lose data, and the existing database had to come under Terraform without downtime.

## Decision

- **Import, don't recreate:** the existing `database-1` instance was imported instead of recreated.
- **Destroy always snapshots:** `skip_final_snapshot = false`, with a snapshot named `database-1-final-<suffix>`.
- **Rebuild from a snapshot:** set `restore_snapshot_identifier`.
- **Stable endpoint:** the identifier stays `database-1`, so the host name never changes.
- **No deletion protection,** because this is a learning account.

## Consequences

- Data survives a destroy and rebuild.
- RDS deletes its managed secret along with the instance, so every rebuild brings a new secret ARN, which has to be updated in two places.
- AWS documents restoring with a managed password only for Oracle, so the restore path must be rehearsed (see [restore-rds-from-snapshot](../runbooks/restore-rds-from-snapshot.md)).
- Snapshots pile up and cost a little until you delete old ones.
