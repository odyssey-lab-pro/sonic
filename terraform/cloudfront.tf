data "aws_acm_certificate" "site" {
  domain      = "sonics.dev"
  statuses    = ["ISSUED"]
  most_recent = true
}

data "aws_ec2_managed_prefix_list" "cloudfront" {
  name = "com.amazonaws.global.cloudfront.origin-facing"
}

resource "random_password" "origin_verify" {
  length  = 40
  special = false
}

resource "aws_cloudfront_function" "ip_restrict" {
  name    = "${var.cluster_name}-ip-restrict"
  runtime = "cloudfront-js-2.0"
  publish = true
  code    = templatefile("${path.module}/ip_restrict.js.tftpl", { allowed_ip = trimsuffix(var.admin_cidr, "/32") })
}

resource "aws_cloudfront_distribution" "main" {
  enabled         = true
  is_ipv6_enabled = false
  aliases         = ["sonics.dev"]
  price_class     = "PriceClass_100"
  comment         = var.cluster_name

  origin {
    origin_id   = "alb"
    domain_name = data.aws_lb.envoy.dns_name

    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }

    custom_header {
      name  = "X-Origin-Verify"
      value = random_password.origin_verify.result
    }
  }

  default_cache_behavior {
    target_origin_id         = "alb"
    viewer_protocol_policy   = "redirect-to-https"
    allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods           = ["GET", "HEAD"]
    cache_policy_id          = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad"
    origin_request_policy_id = "216adef6-5c7f-47e4-b989-5492eafa07d3"

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.ip_restrict.arn
    }
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    acm_certificate_arn      = data.aws_acm_certificate.site.arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }
}

output "cloudfront_domain" {
  value = aws_cloudfront_distribution.main.domain_name
}
