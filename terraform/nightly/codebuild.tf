resource "aws_cloudwatch_log_group" "destroy" {
  name              = "/aws/codebuild/sonic-nightly-destroy"
  retention_in_days = 14
}

resource "aws_codebuild_project" "destroy" {
  name                   = "sonic-nightly-destroy"
  description            = "Destroys the main Sonic stack every night"
  service_role           = aws_iam_role.codebuild.arn
  build_timeout          = 60
  concurrent_build_limit = 1
  source_version         = var.branch

  source {
    type            = "GITHUB"
    location        = var.github_repo
    git_clone_depth = 1
    buildspec       = file("${path.module}/buildspec.yml")

    auth {
      type     = "CODECONNECTIONS"
      resource = data.aws_codestarconnections_connection.github.arn
    }
  }

  environment {
    type         = "LINUX_CONTAINER"
    image        = "aws/codebuild/standard:7.0"
    compute_type = "BUILD_GENERAL1_SMALL"

    environment_variable {
      name  = "MODE"
      value = "destroy"
    }

    environment_variable {
      name  = "TF_VERSION"
      value = var.terraform_version
    }

    environment_variable {
      name  = "STATE_BUCKET"
      value = var.state_bucket
    }

    environment_variable {
      name  = "ACCOUNT_ID"
      value = local.account_id
    }

    environment_variable {
      name  = "TF_VAR_admin_cidr"
      value = "0.0.0.0/32"
    }
  }

  artifacts {
    type = "NO_ARTIFACTS"
  }

  logs_config {
    cloudwatch_logs {
      group_name = aws_cloudwatch_log_group.destroy.name
    }
  }
}
