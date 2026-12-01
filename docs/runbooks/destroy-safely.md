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
- **The destroy stops part-way:** run `terraform destroy` again. Run it from a machine whose role is cluster admin, since the nightly job's access may already be gone.
- **A Helm uninstall fails with "secrets ... is forbidden":** the cluster access entry was removed before the releases. Finish the destroy locally.
- **The `edge` namespace hangs in `Terminating`:** the load balancer controller is already gone, so nothing clears its finalizers. Remove them, and the namespace disappears at once:
  ```bash
  kubectl --context sonic-k8s-tf -n edge patch ingress envoy --type=merge -p '{"metadata":{"finalizers":[]}}'
  kubectl --context sonic-k8s-tf -n edge get targetgroupbindings.elbv2.k8s.aws -o name \
    | xargs -I{} kubectl --context sonic-k8s-tf -n edge patch {} --type=merge -p '{"metadata":{"finalizers":[]}}'
  ```
  Then run `terraform destroy` again.
- **A load balancer or target group is left behind:** the controller never got to clean it up. Check the tags (`elbv2.k8s.aws/cluster=sonic-k8s-tf`), then delete it:
  ```bash
  ARN=$(aws elbv2 describe-load-balancers --profile sonic --query 'LoadBalancers[?starts_with(LoadBalancerName,`k8s-edge-envoy`)].LoadBalancerArn' --output text)
  aws elbv2 delete-load-balancer --load-balancer-arn "$ARN" --profile sonic
  ```
  Delete its target groups a few seconds later, once the listener is gone.
