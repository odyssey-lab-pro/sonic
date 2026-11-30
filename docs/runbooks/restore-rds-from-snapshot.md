# Restore the database from a snapshot

**Use when** rebuilding after a destroy (the normal case), or rolling the data back to an older snapshot.

**Needs** the `sonic` AWS profile. AWS documents restoring with a managed password only for Oracle, so rehearse this path once before you depend on it.

Terraform ignores `restore_snapshot_identifier` while `database-1` exists. To go back to an older snapshot, the current instance has to be removed first. Its own final snapshot is taken on the way out.

1. List the snapshots:
   ```bash
   aws rds describe-db-snapshots --db-instance-identifier database-1 --snapshot-type manual --profile sonic \
     --query 'sort_by(DBSnapshots,&SnapshotCreateTime)[].[DBSnapshotIdentifier,SnapshotCreateTime,Status]' --output table
   ```
2. **Only for a rollback, when the instance still exists:** from `terraform/`, run
   ```bash
   terraform apply -target=aws_db_instance.main -var "final_snapshot_suffix=$(date -u +%Y%m%d-%H%M%S)"
   terraform destroy -target=aws_db_instance.main
   ```
3. Restore: `terraform apply -var "restore_snapshot_identifier=<snapshot>"`.
4. Check that RDS manages the password:
   ```bash
   aws rds describe-db-instances --db-instance-identifier database-1 --profile sonic \
     --query 'DBInstances[0].MasterUserSecret.SecretArn' --output text
   ```
   If this prints `None`, turn it on. This creates a new secret with a new password:
   ```bash
   aws rds modify-db-instance --db-instance-identifier database-1 --manage-master-user-password --apply-immediately --profile sonic
   ```
5. Update the secret ARN in IAM and in Helm, as in step 5 of [rebuild-after-destroy.md](rebuild-after-destroy.md).

## Verify

- From the allowed IP, `https://sonics.dev/dev/db` returns the database name and the server time.
- Check the data you expect is there.
- `terraform plan` shows no changes to `aws_db_instance.main`.
