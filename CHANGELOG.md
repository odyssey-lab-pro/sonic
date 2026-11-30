# Changelog

What was built, in order.

## 2026-11-26: the app and first deployments

- Fastify app with MySQL, credentials read from Secrets Manager.
- Logging to stdout and CloudWatch, Prometheus `/metrics`, rate limiting with a trusted proxy setting.
- Ran on Elastic Beanstalk with a Prometheus agent deploy hook.
- Dockerfile, CodeBuild buildspec pushing images to ECR, first Grafana dashboard.

## 2026-11-27: Kubernetes

- Helm chart for EKS, with the buildspec writing the image tag for Helm.
- Envoy behind an ALB Ingress, routing by path to the four environments.
- Optional remote logger with its own service, a Redis cache with `/cache-demo`, and a Prometheus agent writing to Amazon Managed Prometheus, with a larger dashboard.
- Browser uploads to S3 with a presigned POST (JSON only, 500 KB, API key).

## 2026-11-29: Terraform and the edge

- Optional Pyroscope profiling in dev, and HTTPS on the ALB with an ACM certificate.
- Terraform:
  - state bucket and S3 backend;
  - the new cluster `sonic-k8s-tf`;
  - namespaces, pipeline access, Envoy and the DNS record, adopted by import;
  - the RDS instance, with final snapshots;
  - a logger and a Redis for every environment.
- Prod became the default route, and dev, staging and preview were limited to one IP.
- CloudFront in front of the ALB, with the IP check at the edge and the ALB locked to CloudFront.
- Nightly destroy job, in its own stack, with the schedule disabled and a failure email.
- READMEs, 44 unit tests and a pre-push hook.
- Copilot review guidance and the first branch rules.

## 2026-11-30: contributors

- The repository moved to the `odyssey-lab-pro` organisation.
- Contributor guide, setup, architecture and workflow docs, decision records, runbooks, `CLAUDE.md`.
- Branch policy: `scratch/*` into `main`, promotion pull requests only, admin-only merges into `preview` and `prod`.

## Pending

- Reconnect the pipelines to GitHub after the move. The old connection shows an error, and no pipeline has started on a push since the evening of 2026-11-29.
- Nightly job: apply the 1:00 AM schedule, give its role cluster access, run the tests, then enable it.
- Copilot code review needs a Copilot plan that includes it.
