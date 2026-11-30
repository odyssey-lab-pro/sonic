# Destroy safely

**Use when** you are done for the day and the nightly job is off or skipped. The nightly job runs these same steps at 1:00 AM Central.

**Takes** about 20 minutes (CloudFront and the cluster are slow to remove). **Needs** the `sonic` AWS profile.

1. Make sure no pipeline is running and no one else is running Terraform.
2. `aws sso login --profile sonic`, then `cd terraform`.
3. Give the final database snapshot a unique name. This touches only the database's stored setting:
   ```bash
   terraform apply -target=aws_db_instance.main -var "final_snapshot_suffix=$(date -u +%Y%m%d-%H%M%S)"
   ```
   The plan should change only `final_snapshot_identifier`.
4. Run `terraform destroy`, then read the plan and confirm. Terraform removes Envoy before the load balancer controller, so the ALB is cleaned up.

## Verify

```bash
aws rds describe-db-snapshots --db-instance-identifier database-1 --snapshot-type manual --profile sonic \
  --query 'sort_by(DBSnapshots,&SnapshotCreateTime)[-1].[DBSnapshotIdentifier,Status]' --output text
aws eks list-clusters --profile sonic
```

- **Snapshot:** the newest snapshot is `available`.
- **Cluster:** `sonic-k8s-tf` is gone.
- **DNS:** `sonics.dev` no longer resolves.

## If something goes wrong

- **"Snapshot already exists":** step 3 was skipped. Run it, then destroy again.
- **"Error acquiring the state lock":** another run is active. Wait. Only if you're sure nothing is running, use `terraform force-unlock <id>`.
- **The destroy stops part-way:** run `terraform destroy` again.
- **A load balancer is left behind:** delete it in the EC2 console (it is tagged `elbv2.k8s.aws/cluster=sonic-k8s-tf`).
