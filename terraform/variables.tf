variable "cluster_name" {
  description = "Name of the new EKS cluster"
  type        = string
  default     = "sonic-k8s-tf"
}

variable "kubernetes_version" {
  description = "Kubernetes version for the cluster"
  type        = string
  default     = "1.37"
}

variable "node_min_size" {
  description = "Minimum number of nodes (0 allows scaling to zero)"
  type        = number
  default     = 0
}

variable "node_desired_size" {
  description = "Number of nodes to run"
  type        = number
  default     = 2
}

variable "node_max_size" {
  description = "Maximum number of nodes"
  type        = number
  default     = 3
}

variable "az_names" {
  description = "Availability zones to use. Their default subnets must already carry the kubernetes.io/role/elb=1 tag."
  type        = list(string)
  default     = ["us-east-1c", "us-east-1d"]
}

variable "pipeline_role_names" {
  description = "Roles that may reach the cluster: the CodePipeline service roles that deploy, and the nightly destroy role"
  type        = list(string)
  default = [
    "AWSCodePipelineServiceRole-us-east-1-sonic-dev",
    "AWSCodePipelineServiceRole-us-east-1-sonic-staging-pipeline",
    "AWSCodePipelineServiceRole-us-east-1-sonic-preview",
    "AWSCodePipelineServiceRole-us-east-1-sonic-prod",
    "sonic-nightly-destroy",
  ]
}

variable "restore_snapshot_identifier" {
  description = "Snapshot to restore the database from when it is created. Leave empty otherwise."
  type        = string
  default     = null
}

variable "final_snapshot_suffix" {
  description = "Suffix of the final snapshot taken on destroy. Apply a fresh value (for example a timestamp) right before destroying."
  type        = string
  default     = "manual"
}

variable "logger_redis_envs" {
  description = "Environments that get their own logger and Redis. Remove one to turn it off."
  type        = list(string)
  default     = ["dev", "staging", "preview", "prod"]
}

variable "admin_cidr" {
  description = "Your public IP as a /32 CIDR. Only it can reach /dev, /staging and /preview. Set it in terraform.tfvars, which is gitignored."
  type        = string
  sensitive   = true

  validation {
    condition     = can(regex("^[0-9]{1,3}(\\.[0-9]{1,3}){3}/32$", var.admin_cidr))
    error_message = "admin_cidr must be a single IPv4 address in /32 form, for example 203.0.113.7/32."
  }
}

variable "logger_image_tag" {
  description = "Tag of the logger image in the learning/logger ECR repository"
  type        = string
  default     = "manual1"
}
