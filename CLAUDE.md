# CLAUDE.md

Guidance for AI agents (and a quick start for people) working in this repository.

## What this is

Sonic is a small Fastify (Node 22) app used to learn AWS end to end: EKS, ECR, CodePipeline and CodeBuild, RDS, S3, CloudFront, Route 53, Terraform and observability. The whole environment is built from code, so it can be destroyed every night and rebuilt. Repository: `odyssey-lab-pro/sonic` (public).

Read first: [docs/architecture.md](docs/architecture.md), [docs/workflow.md](docs/workflow.md), [terraform/README.md](terraform/README.md). Reasons behind the design: [docs/decisions/](docs/decisions/). Operations: [docs/runbooks/](docs/runbooks/).

## In one picture

```
Route 53 -> CloudFront (edge IP check) -> ALB (CloudFront only) -> Envoy -> sonic-<env> pods
                                                                   -> RDS MySQL, logger, Redis, S3 uploads (dev)
```

Environments `dev`, `staging`, `preview` and `prod` are namespaces in one EKS cluster, `sonic-k8s-tf`. `sonics.dev/` is prod. `/dev`, `/staging` and `/preview` are open only to one allowed IP.

## Layout

```
src/ index.js test/        the app and its unit tests (node:test, no extra dependencies)
services/logger/           the log-sink service
services/log-gateway/      local log stream: Go producer to Kafka (compose.yaml), see docs/log-stream.md
services/log-stats/        local log stream: Rust consumer that serves per-page counts
deploy/helm/               charts: sonic, envoy, logger, redis, metrics-collector
terraform/                 main stack; bootstrap/ (state bucket); nightly/ (nightly destroy job)
docs/                      setup, architecture, workflow, decisions, runbooks
.github/                   Copilot review guidance, PR template, code owners, rulesets, branch-policy and changeset checks
.changeset/                one changeset per pull request, collected into CHANGELOG.md by `npx changeset version`
```

## Commands

```bash
npm test                                    # unit tests, about a second, no AWS needed
(cd services/log-gateway && go test ./...)  # Go tests for the log stream, no Kafka needed
(cd services/log-stats && cargo test)       # Rust tests for the log stream, no Kafka needed
npx changeset                               # add the changeset every pull request into main needs (--empty if no entry)
helm lint deploy/helm/sonic                 # plus helm template per environment (see docs/setup.md)
cd terraform && terraform fmt -check -recursive && terraform init -backend=false && terraform validate
aws eks update-kubeconfig --name sonic-k8s-tf --profile sonic --alias sonic-k8s-tf
```

## How to work here

- Show a plan first (files and approach) and wait for the maintainer's approval before changing anything. Work in small steps, and say how to verify and how to undo each one.
- Explain AWS and Terraform concepts in plain language before using them. Warn about cost. Use least-privilege IAM.
- The maintainer runs AWS console steps, `terraform apply` and `destroy`, pushes and releases. Give the exact commands instead of running them, and give the git commands after every change.
- Commit messages are short and say what changed. Never add AI attribution trailers.
- Work on `scratch/*` branches. Every pull request into `main` needs a changeset in `.changeset/`. Use `npx changeset --empty` when the change needs no changelog entry. Don't edit `CHANGELOG.md` by hand; `npx changeset version` writes it.
- Never put secrets, IP addresses, email addresses or new account IDs in files. Local values live in gitignored `*.tfvars`.
- Use only public sources: the public npm registry, proxy.golang.org, crates.io, official Docker Hub images and this repository's GitHub organisation.
- Don't add services, modules or abstractions that weren't asked for.

## Gotchas

- Always pass `--context sonic-k8s-tf` to kubectl. The old `sonic-k8s` cluster is gone.
- EKS access entries belong to one cluster. A rebuilt cluster only trusts the creator's role and the roles in `pipeline_role_names`. Add new deployers there.
- After every database rebuild, RDS creates a new managed secret with a new ARN. Update `DB_SECRET_ARN` in `deploy/helm/sonic/values.yaml` and the inline policy on the IAM role `k8s-pod-db-access`. The host stays the same.
- Before `terraform destroy`, apply a fresh `final_snapshot_suffix`. A destroy uses the stored name, and a reused name blocks it.
- The upload API key (secret `sonic-upload-key` in `dev`) is not in Terraform. Recreate it after every rebuild.
- The ALB sees CloudFront's addresses, not the visitor's. The IP check lives in the CloudFront Function (`event.viewer.ip`). Never use `X-Forwarded-For` for access control.
- The CloudFront prefix list takes about 52 of the security group's 60 rules, so the ALB can only listen on port 443.
- Envoy runs with `normalize_path: false`, and the function rejects `..`, `//`, `%` and `\`. Keep both, or path tricks can skip the IP check.
- Keep the Envoy routes, the function's `RESTRICTED` list and `test/ip-restrict.test.js` in sync.
- The ALB is created a minute after Envoy's Ingress, so a first apply can stop at the load balancer lookup. Run `terraform apply` again.
- Nodes are pinned to us-east-1c and us-east-1d because only those default subnets carry `kubernetes.io/role/elb=1`.
- The `t3.medium` nodes fit about 17 pods each, and the cluster runs about 23 of 34. Keep resource requests small.
- `aws_db_instance.main` deliberately ignores changes to `engine_version`, `manage_master_user_password` and `snapshot_identifier`. Remove `import` blocks after the apply that uses them.
- Pipelines read GitHub through a CodeConnections connection. After a repository rename or move, follow [docs/runbooks/reconnect-github.md](docs/runbooks/reconnect-github.md).
- Pull requests into `main` must come from `scratch/*`. Release branches only take promotion pull requests, and only admins merge into `preview` and `prod`.
- All visitors share one rate-limit bucket, because the app sees only Envoy's pod IP (known gap).
