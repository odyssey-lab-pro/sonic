resource "kubernetes_namespace_v1" "this" {
  for_each = toset(["dev", "staging", "preview", "prod", "edge", "monitoring"])

  metadata {
    name   = each.value
    labels = each.value == "edge" ? { name = "edge" } : null
  }

  # Destroy order: nothing depends on the access entries, so without this
  # Terraform removes them first and loses cluster access mid-destroy.
  depends_on = [aws_eks_access_policy_association.pipeline]
}
