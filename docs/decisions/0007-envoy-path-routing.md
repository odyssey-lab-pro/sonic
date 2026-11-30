# 0007: Envoy path routing with prod as the default

- Status: accepted
- Date: 2026-11-29

## Context

Four environments share one cluster. A load balancer per environment costs about $16 a month each and needs four DNS names.

## Decision

One ALB in front of one Envoy. Envoy routes `/dev`, `/staging`, `/preview` and `/prod` to the matching Sonic service, removing the prefix, and sends everything else to prod. So `sonics.dev/` is production. Envoy answers `/healthz` itself for load balancer health checks. Path normalization is off, so Envoy matches the same raw path that CloudFront checked.

## Consequences

- One load balancer and one name for everything.
- App routes must not assume a prefix. The upload page uses relative URLs.
- The non-prod prefixes are reserved. A prod route can't start with `/dev`, `/staging` or `/preview`.
- A new environment needs a route here and an entry in the CloudFront function's restricted list (see [add-environment](../runbooks/add-environment.md)).
