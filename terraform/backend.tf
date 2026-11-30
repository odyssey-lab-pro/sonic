terraform {
  required_version = ">= 1.10"

  backend "s3" {
    bucket       = "sonic-tfstate-228448527899"
    key          = "sonic/terraform.tfstate"
    region       = "us-east-1"
    profile      = "sonic"
    encrypt      = true
    use_lockfile = true
  }
}
