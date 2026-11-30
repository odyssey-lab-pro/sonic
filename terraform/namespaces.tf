resource "kubernetes_namespace_v1" "this" {
  for_each = toset(["dev", "staging", "preview", "prod", "edge", "monitoring"])

  metadata {
    name   = each.value
    labels = each.value == "edge" ? { name = "edge" } : null
  }
}
