data "aws_iam_role" "pipeline" {
  for_each = toset(var.pipeline_role_names)

  name = each.value
}

resource "aws_eks_access_entry" "pipeline" {
  for_each = data.aws_iam_role.pipeline

  cluster_name  = aws_eks_cluster.this.name
  principal_arn = each.value.arn
}

resource "aws_eks_access_policy_association" "pipeline" {
  for_each = data.aws_iam_role.pipeline

  cluster_name  = aws_eks_cluster.this.name
  principal_arn = aws_eks_access_entry.pipeline[each.key].principal_arn
  policy_arn    = "arn:aws:eks::aws:cluster-access-policy/AmazonEKSClusterAdminPolicy"

  access_scope {
    type = "cluster"
  }
}
