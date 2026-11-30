# 0011: Pod Identity for AWS access from pods

- Status: accepted
- Date: 2026-11-27

## Context

Pods need AWS access. Sonic reads the database secret and signs upload policies, the metrics agent writes to Amazon Managed Prometheus, and the load balancer controller manages ALBs. The older approach, IRSA, needs an OIDC provider per cluster and role trust tied to it.

## Decision

Use EKS Pod Identity: the `eks-pod-identity-agent` add-on plus one association per ServiceAccount (`sonic-<env>`, `monitoring/metrics-collector`, `kube-system/aws-load-balancer-controller`). The roles trust `pods.eks.amazonaws.com`, which works for any cluster.

## Consequences

- A rebuilt cluster only recreates the associations. The reused roles `k8s-pod-db-access` and `metrics-collector-pod-role` stay untouched.
- All four environments share the app role, so dev and prod have the same AWS permissions, including the right to upload.
- The agent add-on must run before pods start, which Terraform orders for you.
