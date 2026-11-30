# Architecture

## Request path

```
visitor
  -> Route 53        sonics.dev, an alias record
  -> CloudFront      TLS with the ACM certificate, no caching, edge IP check
  -> ALB             port 443 only, accepts only CloudFront and a secret header
  -> Envoy           edge router in namespace "edge", routes by path prefix
  -> Sonic           one Deployment per environment namespace
       -> MySQL on RDS (database-1, one database per environment)
       -> logger service and Redis (one of each per environment)
       -> S3 (dev only: browser uploads with a presigned POST)
```

The CloudFront Function returns 403 for `/dev`, `/staging` and `/preview` unless the request comes from the allowed IP, and 400 for paths containing `..`, `//`, `%` or `\`. Everything else goes to prod.

## Environments

| Environment | URL | Pipeline starts | Database |
| --- | --- | --- | --- |
| dev | `https://sonics.dev/dev/...` (allowed IP only) | on every push to `main` | `sonic_dev` |
| staging | `https://sonics.dev/staging/...` (allowed IP only) | on every push to `staging` | `sonic_staging` |
| preview | `https://sonics.dev/preview/...` (allowed IP only) | by hand | `sonic_preview` |
| prod | `https://sonics.dev/...` and `/prod/...` (public) | by hand | `sonic_prod` |

Each environment is a Kubernetes namespace with the same name and runs `sonic-<env>`, `logger-<env>` and `redis-<env>`.

## Components

| Component | What it does | Where it is defined |
| --- | --- | --- |
| DNS | `sonics.dev` alias to CloudFront | `terraform/dns.tf` |
| CloudFront and its function | TLS, IP check, secret header to the origin | `terraform/cloudfront.tf`, `terraform/ip_restrict.js.tftpl` |
| ALB | Created by the AWS Load Balancer Controller from Envoy's Ingress | `deploy/helm/envoy/templates/ingress.yaml` |
| Envoy | Path routing, prod by default, `/healthz` for health checks | `deploy/helm/envoy`, installed by `terraform/envoy.tf` |
| EKS cluster `sonic-k8s-tf` | Two `t3.medium` nodes in us-east-1c and us-east-1d, about 17 pods each | `terraform/eks.tf` |
| Sonic app | Fastify app | `src/`, `deploy/helm/sonic`, deployed by the pipelines |
| Database | MySQL 8.4, private, final snapshot on destroy | `terraform/rds.tf` |
| Logger and Redis | Optional log sink and cache per environment | `services/logger`, `deploy/helm/logger`, `deploy/helm/redis`, `terraform/logger_redis.tf` |
| Pod Identity | AWS permissions for pods (database secret, uploads, metrics, load balancers) | `terraform/iam.tf` |
| Metrics | `/metrics` scraped by a Prometheus agent that writes to Amazon Managed Prometheus, shown in Grafana | `deploy/helm/metrics-collector` (installed by hand), `dashboards/sonic.json` |
| Profiling | Pyroscope sampling profiler, dev only, when `PYROSCOPE_SERVER_ADDRESS` is set | `src/profiling.js` (server installed by hand) |
| Nightly destroy | CodeBuild job started at 1:00 AM Central | `terraform/nightly/` |
| Terraform state | Versioned, encrypted S3 bucket | `terraform/bootstrap/` |

## What is not in Terraform

- The four CodePipeline pipelines and their GitHub connection, created in the AWS console.
- The `sonic-<env>` Helm releases, deployed by the pipelines.
- The upload API key secret in the `dev` namespace.
- The metrics collector, the Pyroscope server, the upload bucket and existing IAM roles that are only looked up.

Why things are built this way: [decisions/](decisions/).
