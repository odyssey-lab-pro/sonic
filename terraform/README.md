# Terraform for Sonic

Everything on AWS that can be rebuilt is defined here, so the environment can be destroyed at night and recreated in the morning. Region `us-east-1`, AWS SSO profile `sonic`.

## The three stacks

Each folder has its own state, so one can never delete another.

| Folder | What it holds | State |
| --- | --- | --- |
| `bootstrap/` | The S3 bucket that stores Terraform state (versioned, encrypted, private) | Local file on the laptop (gitignored) |
| `.` (main) | The Sonic environment: EKS, nodes, IAM roles, database, CloudFront, DNS, Helm releases | `s3://sonic-tfstate-<account-id>/sonic/terraform.tfstate` |
| `nightly/` | The scheduled job that destroys the main stack, plus its alert email | `s3://sonic-tfstate-<account-id>/sonic/nightly.tfstate` |

State locking uses S3 lock files (`use_lockfile`), so no DynamoDB table is needed.

## Requirements

- Terraform 1.10 or newer, AWS CLI v2, `kubectl`
- `aws sso login --profile sonic` before every run (the profile name is set in the code)

Local files that are never committed:

| File | Content |
| --- | --- |
| `terraform.tfvars` | `admin_cidr = "x.x.x.x/32"`, your public IP, allowed on `/dev`, `/staging`, `/preview` |
| `nightly/terraform.tfvars` | `alert_email = "..."` and optionally `schedule_enabled = true` |

## What the main stack creates

| File | Resources |
| --- | --- |
| `eks.tf`, `iam.tf` | Cluster `sonic-k8s-tf`, node group (min, desired and max are variables), add-ons, cluster and node roles, Pod Identity roles and associations |
| `access.tf` | EKS access entries so the CodePipeline roles can deploy |
| `namespaces.tf` | `dev`, `staging`, `preview`, `prod`, `edge`, `monitoring` |
| `lbc.tf`, `envoy.tf`, `logger_redis.tf` | AWS Load Balancer Controller, Envoy (the edge router), a logger and a Redis per environment |
| `rds.tf` | MySQL `database-1`, the security group rule for the nodes, final snapshot on destroy, restore variable |
| `cloudfront.tf`, `ip_restrict.js.tftpl` | CloudFront distribution, the edge IP check, the secret header that locks the ALB to CloudFront |
| `dns.tf` | The `sonics.dev` alias record |
| `vpc.tf`, `provider.tf`, `backend.tf`, `variables.tf` | Lookups of the default VPC, providers, backend, inputs |

Looked up, never managed here: the default VPC and its subnets, the IAM roles `k8s-pod-db-access`, `metrics-collector-pod-role` and the pipeline roles, the load balancer controller IAM policy, the ACM certificate, the Route 53 zone. The pipelines are created in the console.

## Runbooks

The step-by-step versions live in [docs/runbooks/](../docs/runbooks/):

- [Rebuild after a destroy](../docs/runbooks/rebuild-after-destroy.md): restore from the newest snapshot, then update the new database secret ARN and recreate the upload key.
- [Destroy safely](../docs/runbooks/destroy-safely.md)
- [Restore the database from a snapshot](../docs/runbooks/restore-rds-from-snapshot.md)
- [Add an environment](../docs/runbooks/add-environment.md)
- [Rotate the upload API key](../docs/runbooks/rotate-upload-api-key.md)
- [Reconnect the pipelines to GitHub](../docs/runbooks/reconnect-github.md)

In short, a destroy reads the final snapshot name from the state, so set a new one first:

```bash
terraform apply -target=aws_db_instance.main -var "final_snapshot_suffix=$(date -u +%Y%m%d-%H%M%S)"   # changes only the stored name
terraform destroy
```

Terraform removes Envoy first, so the controller can delete the load balancer. `sonics.dev` stops resolving until the next rebuild.

## Nightly destroy (`nightly/`)

A CodeBuild project (`sonic-nightly-destroy`) checks out `main`, installs Terraform, and runs the two commands above automatically. An EventBridge Scheduler entry starts it at 1:00 AM US Central (`America/Chicago`, so daylight saving is handled). A failed, stopped or timed-out build sends an email through SNS. The build role is scoped to the `sonic-k8s-tf*` resources, `database-1`, the hosted zone and the state key, and it is denied any change to its own stack.

Safety checks before it destroys: the AWS account must match, the skip marker is honored, and an empty state means it does nothing. A held state lock makes it fail safely if you are running Terraform at the same time.

**The schedule starts disabled.** Before enabling it (`schedule_enabled = true` in `nightly/terraform.tfvars`, then `terraform apply` in `nightly/`):

1. The job's role must be able to reach the cluster. Add `sonic-nightly-destroy` to `pipeline_role_names` and make the namespaces and the load balancer controller release depend on the access policy association, so the access entry is removed last.
2. Everything must be pushed to `main`, because the job destroys what is on GitHub.
3. Confirm the alert email subscription in the message AWS sent.
4. Test, in order (the project name is `sonic-nightly-destroy`):
   ```bash
   # read-only dry run: checkout, install, backend, credentials, refresh
   aws codebuild start-build --project-name sonic-nightly-destroy --profile sonic \
     --environment-variables-override name=MODE,value=plan,type=PLAINTEXT
   # prove the failure email arrives
   aws codebuild start-build --project-name sonic-nightly-destroy --profile sonic \
     --environment-variables-override name=MODE,value=fail,type=PLAINTEXT
   ```
   Then run one real destroy yourself and watch it: `aws codebuild start-build --project-name sonic-nightly-destroy --profile sonic`. Delete permissions can only be proven by a real destroy.

**Skip a night.** The marker holds the first date (Central) the job may run again. Before midnight, skip the coming 1:00 AM run with:

```bash
echo "$(TZ=America/Chicago date -v+2d +%F)" | aws s3 cp - s3://sonic-tfstate-<account-id>/sonic/skip-until --profile sonic
```

Between midnight and 1:00 AM use `-v+1d`. Remove it with `aws s3 rm s3://sonic-tfstate-<account-id>/sonic/skip-until --profile sonic`. To pause for longer, set `schedule_enabled = false` and apply.

**Turn it off.** Pause it as above, or run `terraform destroy` in `nightly/` (this does not touch the main stack).

## Approximate cost

| State | Per hour |
| --- | --- |
| Running with 2 `t3.medium` nodes | about $0.20 |
| Scaled to zero nodes (the cluster still bills) | about $0.10 |
| Destroyed | about $0, plus snapshots and the state bucket (cents) |

CloudFront, the edge function, Scheduler and SNS cost about nothing at this traffic. The nightly job costs roughly $4 a month.

## Known gaps

- The database secret ARN changes on every rebuild and is updated by hand (see the rebuild runbook).
- Restoring with a managed master password is documented by AWS only for Oracle. Rehearse a restore from a snapshot before relying on it.
- All visitors share one rate-limit bucket, because the app sees only Envoy's pod IP.
- The first apply after a cluster is created can stop at the load balancer lookup and needs a second run.
- The metrics-collector chart (`deploy/helm/metrics-collector`) and the Pyroscope server are installed by hand and are not part of Terraform.
- If your public IP changes, update `admin_cidr` in `terraform.tfvars` and run `terraform apply`.
- An old load balancer from the previous cluster may still exist and cost money. Check the EC2 console.
- After the repository moved to the `odyssey-lab-pro` organisation, the pipelines must be reconnected to GitHub ([runbook](../docs/runbooks/reconnect-github.md)). Until then they don't start on pushes.
- Each promotion pull request creates a merge commit, so every environment builds its own image from the same code. Pinning the base image in the `Dockerfile` would keep those builds identical.
