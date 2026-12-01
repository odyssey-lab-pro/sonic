# Review guidance for Sonic

Sonic is a small Fastify app on EKS. Workloads are Helm charts in `deploy/helm/`. AWS infrastructure is Terraform in `terraform/`: the main stack, `nightly/` (the nightly destroy job) and `bootstrap/` (the state bucket). Keep reviews short and focus on correctness, security and cost. Skip style points that `terraform fmt` or the tests already catch.

## Terraform

- A pull request that changes Terraform code under `terraform/` (`*.tf`, `*.tftpl` or `.terraform.lock.hcl` files) must include the `terraform plan` summary (`Plan: X to add, Y to change, Z to destroy`) for each stack it touches. If it is missing, ask for it. Documentation-only changes, such as `terraform/README.md`, don't need one.
- Call out every resource the change would replace or destroy. Treat these as high risk: `aws_db_instance.main`, `aws_eks_cluster.this`, `aws_eks_node_group.this`, `aws_cloudfront_distribution.main`, `aws_route53_record.apex`, and anything in `terraform/bootstrap/`.
- The database must keep `skip_final_snapshot = false`.
- `import` blocks are for one-time adoption and must be removed after the apply that uses them.
- The nightly destroy role in `terraform/nightly/iam.tf` must keep its Deny statements and must never gain permissions over the nightly stack's own resources.

## Secrets and identifying values

- Flag hardcoded secrets: passwords, tokens, API keys, private keys and AWS access keys. Secrets belong in Secrets Manager, Kubernetes secrets or gitignored `*.tfvars` files.
- Flag real IP addresses and `/32` CIDRs. The allowed admin IP comes only from `admin_cidr` in the gitignored `terraform/terraform.tfvars`. `0.0.0.0` placeholders and the documentation ranges (`192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`) used in tests are fine.
- Flag new hardcoded AWS account IDs and email addresses, and prefer variables or data lookups. The account ID already in bucket names, the ECR image repository and the certificate ARN is accepted (Terraform backends cannot use variables).

## IAM

- Flag wildcards: `"*"` in actions or resources, service-wide actions such as `iam:*` or `s3:*`, managed admin policies, and wildcard principals. Ask for resource-scoped ARNs or a written justification.
- Accepted exceptions: read-only `Describe*`, `Get*` and `List*` actions on `*`, and the nightly role's `eks:*` scoped to the `sonic-k8s-tf` resources.
- Trust policies must name one service principal. For Pod Identity that is `pods.eks.amazonaws.com` with `sts:AssumeRole` and `sts:TagSession`.

## Helm values

- When a key changes in one of `deploy/helm/sonic/values-{dev,staging,preview,prod}.yaml`, check the other three. Differences must be intentional. The known dev-only settings are `UPLOAD_BUCKET`, `uploadKeySecret` and `PYROSCOPE_SERVER_ADDRESS`.
- `LOGGER_SERVICE_URL` and `REDIS_URL` must point at the environment's own namespace (`<service>.<env>.svc.cluster.local`).
- A new environment variable needs a safe default in `deploy/helm/sonic/values.yaml` (empty means off), and the app must keep working when it is unset.
- The Envoy routes in `deploy/helm/envoy/values.yaml`, the restricted list in `terraform/ip_restrict.js.tftpl` and `test/ip-restrict.test.js` must stay in sync.
- Keep resource requests small. The cluster runs on two `t3.medium` nodes with about 17 pods each.

## Cost

- For any new AWS resource, ask for a rough monthly cost and whether the nightly destroy removes it. Resources in `terraform/nightly/` and `terraform/bootstrap/` are never destroyed.
- Flag always-on or easily forgotten costs: NAT gateways, extra load balancers, public IPv4 addresses, larger instance classes, Multi-AZ databases and anything created outside Terraform.

## App code

- Optional features (remote logger, Redis cache, profiling, uploads) must fail open and stay off when their environment variable is unset.
- New behaviour needs a test in `test/` (Node's built-in test runner, no new dependencies).
- The local log stream services, `services/log-gateway` (Go) and `services/log-stats` (Rust), keep their tests next to their code (`go test ./...`, `cargo test`). They run only on a laptop, with Kafka from `compose.yaml`, and have no Helm chart or Terraform.
