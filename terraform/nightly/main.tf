terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  backend "s3" {
    bucket       = "sonic-tfstate-228448527899"
    key          = "sonic/nightly.tfstate"
    region       = "us-east-1"
    profile      = "sonic"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region  = "us-east-1"
  profile = "sonic"
}

data "aws_caller_identity" "current" {}

data "aws_codestarconnections_connection" "github" {
  name = var.github_connection_name
}

data "aws_route53_zone" "main" {
  name = "sonics.dev"
}

data "aws_kms_alias" "rds" {
  name = "alias/aws/rds"
}

data "aws_vpc" "default" {
  default = true
}

data "aws_security_group" "default" {
  vpc_id = data.aws_vpc.default.id
  name   = "default"
}
