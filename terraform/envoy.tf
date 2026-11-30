resource "helm_release" "envoy" {
  name      = "envoy"
  namespace = kubernetes_namespace_v1.this["edge"].metadata[0].name
  chart     = "${path.module}/../deploy/helm/envoy"

  set = [
    { name = "ingress.cloudfrontPrefixList", value = data.aws_ec2_managed_prefix_list.cloudfront.id },
  ]

  set_sensitive = [
    { name = "ingress.originVerify", value = random_password.origin_verify.result },
  ]

  depends_on = [helm_release.lbc, aws_eks_access_policy_association.pipeline]
}

data "aws_lb" "envoy" {
  tags = {
    "elbv2.k8s.aws/cluster" = var.cluster_name
    "ingress.k8s.aws/stack" = "edge/envoy"
  }

  depends_on = [helm_release.envoy]
}
