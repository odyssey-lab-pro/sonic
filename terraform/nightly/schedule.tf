data "aws_iam_policy_document" "scheduler_trust" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["scheduler.amazonaws.com"]
    }
  }
}

data "aws_iam_policy_document" "scheduler_start" {
  statement {
    actions   = ["codebuild:StartBuild"]
    resources = [aws_codebuild_project.destroy.arn]
  }
}

resource "aws_iam_role" "scheduler" {
  name               = "sonic-nightly-scheduler"
  assume_role_policy = data.aws_iam_policy_document.scheduler_trust.json
}

resource "aws_iam_role_policy" "scheduler_start" {
  name   = "start-destroy-build"
  role   = aws_iam_role.scheduler.id
  policy = data.aws_iam_policy_document.scheduler_start.json
}

resource "aws_scheduler_schedule" "nightly" {
  name                         = "sonic-nightly-destroy"
  description                  = "Starts the nightly destroy at 1:00 AM US Central time"
  state                        = var.schedule_enabled ? "ENABLED" : "DISABLED"
  schedule_expression          = "cron(0 1 * * ? *)"
  schedule_expression_timezone = "America/Chicago"

  flexible_time_window {
    mode = "OFF"
  }

  target {
    arn      = "arn:aws:scheduler:::aws-sdk:codebuild:startBuild"
    role_arn = aws_iam_role.scheduler.arn
    input    = jsonencode({ ProjectName = aws_codebuild_project.destroy.name })
  }
}
