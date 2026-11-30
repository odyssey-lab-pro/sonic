resource "helm_release" "envoy" {
  name      = "envoy"
  namespace = kubernetes_namespace_v1.this["edge"].metadata[0].name
  chart     = "${path.module}/../deploy/helm/envoy"

  depends_on = [helm_release.lbc]
}

data "aws_lb" "envoy" {
  tags = {
    "elbv2.k8s.aws/cluster" = var.cluster_name
    "ingress.k8s.aws/stack" = "edge/envoy"
  }

  depends_on = [helm_release.envoy]
}
