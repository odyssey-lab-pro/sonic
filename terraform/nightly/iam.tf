locals {
  account_id = data.aws_caller_identity.current.account_id
  eks_arn    = "arn:aws:eks:us-east-1:${local.account_id}"
}

data "aws_iam_policy_document" "codebuild_trust" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["codebuild.amazonaws.com"]
    }
  }
}

data "aws_iam_policy_document" "destroy" {
  statement {
    sid       = "Logs"
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.destroy.arn}:*"]
  }

  statement {
    sid = "Source"
    actions = [
      "codeconnections:GetConnection",
      "codeconnections:GetConnectionToken",
      "codeconnections:UseConnection",
      "codestar-connections:GetConnection",
      "codestar-connections:GetConnectionToken",
      "codestar-connections:UseConnection",
    ]
    resources = [data.aws_codestarconnections_connection.github.arn]
  }

  statement {
    sid       = "StateBucket"
    actions   = ["s3:ListBucket"]
    resources = ["arn:aws:s3:::${var.state_bucket}"]
  }

  statement {
    sid     = "StateObjects"
    actions = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    resources = [
      "arn:aws:s3:::${var.state_bucket}/sonic/terraform.tfstate",
      "arn:aws:s3:::${var.state_bucket}/sonic/terraform.tfstate.tflock",
    ]
  }

  statement {
    sid       = "SkipMarker"
    actions   = ["s3:GetObject"]
    resources = ["arn:aws:s3:::${var.state_bucket}/sonic/skip-until"]
  }

  statement {
    sid     = "Eks"
    actions = ["eks:*"]
    resources = [
      "${local.eks_arn}:cluster/sonic-k8s-tf",
      "${local.eks_arn}:nodegroup/sonic-k8s-tf/*",
      "${local.eks_arn}:addon/sonic-k8s-tf/*",
      "${local.eks_arn}:access-entry/sonic-k8s-tf/*",
      "${local.eks_arn}:podidentityassociation/sonic-k8s-tf/*",
    ]
  }

  statement {
    sid = "ClusterRoles"
    actions = [
      "iam:DeleteRole",
      "iam:DeleteRolePolicy",
      "iam:DetachRolePolicy",
      "iam:GetRolePolicy",
      "iam:ListAttachedRolePolicies",
      "iam:ListInstanceProfilesForRole",
      "iam:ListRolePolicies",
      "iam:ListRoleTags",
    ]
    resources = ["arn:aws:iam::${local.account_id}:role/sonic-k8s-tf-*"]
  }

  statement {
    sid       = "IamRead"
    actions   = ["iam:GetPolicy", "iam:GetPolicyVersion", "iam:GetRole", "iam:ListPolicies"]
    resources = ["*"]
  }

  statement {
    sid       = "Ec2Read"
    actions   = ["ec2:Describe*", "ec2:GetManagedPrefixListEntries"]
    resources = ["*"]
  }

  statement {
    sid       = "DatabaseRule"
    actions   = ["ec2:RevokeSecurityGroupIngress"]
    resources = ["arn:aws:ec2:us-east-1:${local.account_id}:security-group/${data.aws_security_group.default.id}"]
  }

  statement {
    sid     = "Database"
    actions = ["rds:AddTagsToResource", "rds:CreateDBSnapshot", "rds:DeleteDBInstance", "rds:ListTagsForResource"]
    resources = [
      "arn:aws:rds:us-east-1:${local.account_id}:db:database-1",
      "arn:aws:rds:us-east-1:${local.account_id}:snapshot:database-1-final-*",
    ]
  }

  statement {
    sid       = "DatabaseRead"
    actions   = ["rds:Describe*"]
    resources = ["*"]
  }

  statement {
    sid = "DatabaseKey"
    actions = [
      "kms:CreateGrant",
      "kms:Decrypt",
      "kms:DescribeKey",
      "kms:Encrypt",
      "kms:GenerateDataKey*",
      "kms:ReEncrypt*",
    ]
    resources = [data.aws_kms_alias.rds.target_key_arn]

    condition {
      test     = "StringEquals"
      variable = "kms:ViaService"
      values   = ["rds.us-east-1.amazonaws.com"]
    }
  }

  statement {
    sid = "Dns"
    actions = [
      "route53:ChangeResourceRecordSets",
      "route53:GetHostedZone",
      "route53:ListResourceRecordSets",
      "route53:ListTagsForResource",
    ]
    resources = ["arn:aws:route53:::hostedzone/${data.aws_route53_zone.main.zone_id}"]
  }

  statement {
    sid       = "DnsRead"
    actions   = ["route53:GetChange", "route53:ListHostedZones", "route53:ListHostedZonesByName"]
    resources = ["*"]
  }

  statement {
    sid = "Cdn"
    actions = [
      "cloudfront:DeleteDistribution",
      "cloudfront:DeleteFunction",
      "cloudfront:DescribeFunction",
      "cloudfront:GetDistribution",
      "cloudfront:GetDistributionConfig",
      "cloudfront:GetFunction",
      "cloudfront:ListTagsForResource",
      "cloudfront:UpdateDistribution",
    ]
    resources = [
      "arn:aws:cloudfront::${local.account_id}:distribution/*",
      "arn:aws:cloudfront::${local.account_id}:function/*",
    ]
  }

  statement {
    sid = "LookupsRead"
    actions = [
      "acm:DescribeCertificate",
      "acm:GetCertificate",
      "acm:ListCertificates",
      "acm:ListTagsForCertificate",
      "elasticloadbalancing:Describe*",
    ]
    resources = ["*"]
  }

  statement {
    sid       = "DenyNightlyServices"
    effect    = "Deny"
    actions   = ["codebuild:DeleteProject", "codebuild:UpdateProject", "events:*", "scheduler:*", "sns:*"]
    resources = ["*"]
  }

  statement {
    sid    = "DenyNightlyRoles"
    effect = "Deny"
    actions = [
      "iam:AttachRolePolicy",
      "iam:DeleteRole",
      "iam:DeleteRolePolicy",
      "iam:DetachRolePolicy",
      "iam:PutRolePolicy",
      "iam:UpdateAssumeRolePolicy",
    ]
    resources = ["arn:aws:iam::${local.account_id}:role/sonic-nightly-*"]
  }
}

resource "aws_iam_role" "codebuild" {
  name               = "sonic-nightly-destroy"
  assume_role_policy = data.aws_iam_policy_document.codebuild_trust.json
}

resource "aws_iam_role_policy" "destroy" {
  name   = "destroy-main-stack"
  role   = aws_iam_role.codebuild.id
  policy = data.aws_iam_policy_document.destroy.json
}
