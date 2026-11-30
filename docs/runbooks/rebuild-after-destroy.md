# Rebuild after a destroy

**Use when** the main stack was destroyed, by the nightly job or by hand, and you want the environment back.

**Takes** 20 to 30 minutes. **Needs** the `sonic` AWS profile, Terraform 1.10 or newer, and `terraform/terraform.tfvars` with `admin_cidr`.

1. `aws sso login --profile sonic`
2. If your public IP changed, update `admin_cidr` in `terraform/terraform.tfvars`.
3. Find the newest database snapshot:
   ```bash
   aws rds describe-db-snapshots --db-instance-identifier database-1 --snapshot-type manual --profile sonic \
     --query 'sort_by(DBSnapshots,&SnapshotCreateTime)[-1].DBSnapshotIdentifier' --output text
   ```
4. From `terraform/`, run `terraform apply -var "restore_snapshot_identifier=<snapshot>"`, then review the plan and confirm. If it stops at the load balancer lookup, run `terraform apply` again.
5. Point the app at the new database secret. Its ARN changes with every rebuild.
   ```bash
   ARN=$(terraform output -raw db_secret_arn)
   aws iam put-role-policy --role-name k8s-pod-db-access --policy-name k8s-pod-db-accessPolicy --profile sonic \
     --policy-document "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Action\":\"secretsmanager:GetSecretValue\",\"Resource\":\"$ARN\"}]}"
   ```
   Then set `DB_SECRET_ARN` in `deploy/helm/sonic/values.yaml` to the same ARN, in a pull request. It reaches each environment through the normal promotions.
6. Point kubectl at the new cluster: `aws eks update-kubeconfig --name sonic-k8s-tf --profile sonic --alias sonic-k8s-tf`
7. Recreate the upload key in `dev`. See [rotate-upload-api-key.md](rotate-upload-api-key.md).
8. Deploy the apps. Merge or promote as usual, or start the pipelines by hand: `aws codepipeline start-pipeline-execution --name sonic-dev --profile sonic`.

## Verify

- `kubectl --context sonic-k8s-tf get pods -A`: everything is `Running`.
- `curl -s -o /dev/null -w "%{http_code}\n" https://sonics.dev/home` prints 200.
- From the allowed IP, `https://sonics.dev/dev/db` returns the database name.
- `terraform plan` shows no changes.

## If something goes wrong

- **The apply fails part-way:** fix the cause and run `terraform apply` again. It continues where it stopped.
- **`/db` fails with an access error:** step 5 was missed, or the pipeline hasn't deployed the new values yet.
