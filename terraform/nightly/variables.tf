variable "alert_email" {
  description = "Email address that receives a message when the nightly destroy fails. Set it in terraform.tfvars, which is gitignored."
  type        = string
  sensitive   = true
}

variable "schedule_enabled" {
  description = "Whether the nightly schedule fires. It starts disabled; enable it only after the test runs pass."
  type        = bool
  default     = false
}

variable "github_repo" {
  description = "Repository the job checks out"
  type        = string
  default     = "https://github.com/odyssey-lab-pro/sonic.git"
}

variable "github_connection_name" {
  description = "Name of the CodeConnections GitHub connection that can read the repository"
  type        = string
  default     = "odyssey-lab-pro-github"
}

variable "branch" {
  description = "Branch of the repository the job destroys from"
  type        = string
  default     = "main"
}

variable "terraform_version" {
  description = "Terraform version installed in the build"
  type        = string
  default     = "1.17.2"
}

variable "state_bucket" {
  description = "Bucket that holds the Terraform state of the main stack"
  type        = string
  default     = "sonic-tfstate-228448527899"
}
