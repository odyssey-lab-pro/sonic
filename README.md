# Sonic

A small Fastify (Node 22) app used to learn AWS hands-on: EKS, ECR, CodePipeline and CodeBuild, RDS, S3, CloudFront, Route 53, Terraform and observability. The goal is a repeatable build that can be torn down and rebuilt cheaply.

New here? Start with [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/setup.md](docs/setup.md). All docs are listed in [docs/README.md](docs/README.md), and AI agents start from [CLAUDE.md](CLAUDE.md).

## What the app does

| Route | Purpose |
| --- | --- |
| `GET /home`, `/login`, `/logout` | Plain text demo routes (`/login` and `/db` have a stricter rate limit) |
| `GET /db` | Runs a query against MySQL and returns the database name and server time |
| `GET /cache-demo` | Returns `miss`, then `hit` for 30 seconds when Redis is configured |
| `GET /upload`, `POST /uploads/presign` | Browser upload of a JSON file (up to 500 KB) straight to S3 with a presigned POST. Only active when `UPLOAD_BUCKET` and `UPLOAD_API_KEY` are set (dev only) |
| `GET /metrics` | Prometheus metrics (requests, DB queries) |

## Repository layout

```
index.js                  app entry point
src/                      app code, one small file per concern (config, db, cache, logger, uploads, ...)
services/logger/          tiny log-collector service (separate image)
test/                     unit tests (Node's built-in test runner, no extra dependencies)
.githooks/pre-push        runs the tests before every push (enable it once, see Tests)
.github/                  Copilot review guidance, PR template, code owners, rulesets, branch-policy check
Dockerfile, buildspec.yml image build used by the CodePipeline pipelines
deploy/helm/              one Helm chart per workload: sonic, envoy, logger, redis, metrics-collector
dashboards/sonic.json     Grafana dashboard for the metrics
terraform/                all AWS infrastructure (see terraform/README.md)
docs/                     setup, architecture, workflow, decision records, runbooks
.changeset/               one changeset per pull request, collected into CHANGELOG.md
CONTRIBUTING.md, CLAUDE.md, CHANGELOG.md
```

## Environments and the public URL

Four environments run in one EKS cluster, one namespace each: `dev`, `staging`, `preview`, `prod`.

```
visitor -> CloudFront (sonics.dev) -> ALB -> Envoy -> prod (default) or /dev, /staging, /preview
```

- `https://sonics.dev/...` goes to **prod**. `/prod/...` also works.
- `/dev`, `/staging` and `/preview` are reachable only from one allowed IP. The check runs in a CloudFront Function, and everyone else gets a 403.
- The ALB accepts traffic only from CloudFront and only with a secret header.

## Configuration

The app reads environment variables. Helm sets them per environment in `deploy/helm/sonic/values-<env>.yaml`.

| Variable | Meaning |
| --- | --- |
| `PORT`, `HOST` | Listen address (default `3000`, `0.0.0.0`) |
| `ENV_NAME`, `DB_NAME` | Environment name and MySQL database name |
| `DB_HOST`, `DB_SECRET_ARN`, `AWS_REGION` | MySQL host and the Secrets Manager secret (username and password) |
| `LOG_LEVEL` | Log level (default `info`) |
| `LOGGER_SERVICE_URL` | Also send logs to the logger service. Unset means stdout only |
| `REDIS_URL` | Enable the cache. Unset means no cache |
| `UPLOAD_BUCKET`, `UPLOAD_API_KEY` | Enable uploads (the key comes from a Kubernetes secret) |
| `PYROSCOPE_SERVER_ADDRESS` | Enable continuous profiling. Unset means off |
| `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW`, `RATE_LIMIT_STRICT_MAX`, `TRUST_PROXY` | Rate limiting |

Logging, the cache and profiling fail open. If the service they talk to is down, the app keeps serving.

## Run locally

```bash
npm ci
DB_HOST=... DB_SECRET_ARN=... DB_NAME=... AWS_REGION=us-east-1 node index.js
```

Without the database variables `/db` fails, but the other routes work. Local AWS access uses the `sonic` SSO profile (`aws sso login --profile sonic`).

## Tests

```bash
npm test
```

Takes about a second and needs no AWS access or running services. It covers the config defaults and overrides, logger targets, routes, the cache (including a failing Redis), the database module (secret and pool handling, failure counting), uploads (API key, file name rules, signed policy limits), profiling (off by default, never crashes the app), the metrics endpoint, the CloudFront IP check function, and the logger service.

Not covered: `index.js` startup, the log-streaming transport, and anything that needs a real MySQL or AWS account.

The local log stream's Go and Rust services have their own tests. See [docs/log-stream.md](docs/log-stream.md#tests).

Enable the pre-push hook once per clone, so the tests run before every push and a failing test cancels it:

```bash
git config core.hooksPath .githooks
```

The hook can be skipped with `git push --no-verify`, and it cannot stop force pushes. It is a safety net, not a lock.

## Making changes

Work on a `scratch/<short-description>` branch and open a pull request into `main`. The maintainer must approve it, and GitHub Copilot is asked to review it (advice only). Nobody can push directly to `main`, `staging`, `preview` or `prod`, force-push them or delete them.

```bash
git switch main && git pull && git switch -c scratch/my-change
# edit, then add a changeset (npx changeset --empty if no changelog entry is needed) and commit
npx changeset
git push -u origin scratch/my-change   # the pre-push hook runs the tests
gh pr create --base main --fill
gh pr merge --squash --delete-branch   # after approval; the push to main starts the sonic-dev pipeline
```

The full branch rules, the release steps and what each pipeline does are in [docs/workflow.md](docs/workflow.md). The rules live in `.github/rulesets/` and the `branch-policy` check in `.github/workflows/`. In an emergency, an admin can set a ruleset's enforcement to Disabled under Settings → Rules → Rulesets, then turn it back on.

## Deploying the app

Each environment has a CodePipeline pipeline (`sonic-dev`, `sonic-staging-pipeline`, `sonic-preview`, `sonic-prod`). A pipeline pulls its branch, builds the image with CodeBuild, pushes it to ECR (tagged with the first 7 characters of the commit), and deploys the `sonic` Helm chart to its namespace. `sonic-dev` and `sonic-staging-pipeline` start automatically on a push to their branch. `sonic-preview` and `sonic-prod` are started by hand.

Flow: `main` (dev) -> `staging` -> `preview` -> `prod`, each step a promotion pull request. Only admins can merge into `preview` and `prod`. The commands are in [docs/workflow.md](docs/workflow.md#releasing).

The pipelines and their GitHub connection are created in the AWS console. Everything else is in Terraform.

## Infrastructure

See [terraform/README.md](terraform/README.md) for the three stacks, the rebuild and destroy runbooks, the nightly destroy job, and known gaps.

## Secrets and local files

Never committed: `.env`, `*.tfvars`, `*.tfstate*`, `.terraform/`. Passwords come from Secrets Manager, and the upload key comes from a Kubernetes secret. The project uses the public npm registry (`.npmrc`).
