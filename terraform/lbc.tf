resource "helm_release" "lbc" {
  name       = "aws-load-balancer-controller"
  namespace  = "kube-system"
  repository = "https://aws.github.io/eks-charts"
  chart      = "aws-load-balancer-controller"
  version    = "3.7.0"

  set = [
    { name = "clusterName", value = aws_eks_cluster.this.name },
    { name = "region", value = "us-east-1" },
    { name = "vpcId", value = data.aws_vpc.default.id },
    { name = "serviceAccount.create", value = "true" },
    { name = "serviceAccount.name", value = "aws-load-balancer-controller" },
  ]

  depends_on = [
    aws_eks_node_group.this,
    aws_eks_addon.coredns,
    aws_eks_pod_identity_association.lbc,
    aws_eks_access_policy_association.pipeline,
  ]
}
