# 0008: CloudFront in front of the ALB

- Status: accepted
- Date: 2026-11-29

## Context

The ALB was open to the internet. An IP check at the ALB stops working once a CDN sits in front of it, because the ALB then sees the CDN's addresses. The `X-Forwarded-For` header can be forged by visitors.

## Decision

- **CloudFront serves `sonics.dev`** with the ACM certificate. Caching is disabled, and all headers, cookies and query strings are forwarded.
- **A CloudFront Function does the IP check.** It reads `event.viewer.ip`, which CloudFront sets, not the visitor. It returns 403 on the restricted prefixes for anyone but the allowed IP, and 400 for paths containing `..`, `//`, `%` or `\`.
- **IPv6 is off,** so the single `/32` check is exact.
- **The ALB is locked to CloudFront.** It listens on port 443 only, accepts only CloudFront's managed prefix list, and forwards only requests that carry a secret header CloudFront adds.

## Consequences

- Hitting the ALB directly times out.
- The allowed IP lives only in a gitignored tfvars file and the deployed function, so changing it is a `terraform apply`.
- Behind a VPN or corporate proxy, the IP CloudFront sees is the proxy's.
- The prefix list uses most of the security group's rule quota, so the ALB can't open a second port.
- There is no WAF yet.
