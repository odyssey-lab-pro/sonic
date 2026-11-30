---
"sonic": patch
---

Make the nightly destroy work end to end: give its role cluster access and keep that access until the Kubernetes resources are gone, fix the AWS profile the build writes, add the three read permissions the plan needs, and document the stuck-namespace and orphaned load balancer cleanup.
