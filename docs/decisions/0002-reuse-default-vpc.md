# 0002: Reuse the default VPC

- Status: accepted
- Date: 2026-11-29

## Context

A custom VPC with private subnets needs NAT gateways, which cost about $32 a month each plus data, and more Terraform. This is a low-traffic learning account, and the database already lived in the default VPC.

## Decision

Look up the default VPC and its public subnets with data sources instead of creating a network. Nodes get public addresses. The database is not publicly accessible, and MySQL is allowed only from listed security groups, including the cluster's. Pin the cluster and nodes to us-east-1c and us-east-1d, whose subnets already carry the `kubernetes.io/role/elb=1` tag that the load balancer controller looks for.

## Consequences

- No NAT cost and no network to maintain.
- Nodes have public addresses, protected by security groups.
- Load balancer zones and node zones must match. A mismatch caused 503 errors earlier.
- Adding a zone means tagging its subnet first.
- Moving to private subnets later means a new VPC and a cluster rebuild.
