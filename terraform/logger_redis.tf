resource "helm_release" "logger" {
  for_each = toset(var.logger_redis_envs)

  name      = "logger-${each.key}"
  namespace = kubernetes_namespace_v1.this[each.key].metadata[0].name
  chart     = "${path.module}/../deploy/helm/logger"

  set = [
    { name = "image.tag", value = var.logger_image_tag },
  ]

  depends_on = [helm_release.lbc, aws_eks_access_policy_association.pipeline]
}

resource "helm_release" "redis" {
  for_each = toset(var.logger_redis_envs)

  name      = "redis-${each.key}"
  namespace = kubernetes_namespace_v1.this[each.key].metadata[0].name
  chart     = "${path.module}/../deploy/helm/redis"

  depends_on = [helm_release.lbc, aws_eks_access_policy_association.pipeline]
}
