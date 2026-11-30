data "aws_route53_zone" "main" {
  name = "sonics.dev"
}

resource "aws_route53_record" "apex" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "sonics.dev"
  type    = "A"

  alias {
    name                   = "dualstack.${data.aws_lb.envoy.dns_name}"
    zone_id                = data.aws_lb.envoy.zone_id
    evaluate_target_health = true
  }
}
