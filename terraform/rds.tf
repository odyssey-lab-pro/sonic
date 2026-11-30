data "aws_security_group" "default" {
  vpc_id = data.aws_vpc.default.id
  name   = "default"
}

resource "aws_vpc_security_group_ingress_rule" "rds_from_cluster" {
  security_group_id            = data.aws_security_group.default.id
  referenced_security_group_id = aws_eks_cluster.this.vpc_config[0].cluster_security_group_id
  ip_protocol                  = "tcp"
  from_port                    = 3306
  to_port                      = 3306
  description                  = "MySQL from ${var.cluster_name} nodes"
}

resource "aws_db_instance" "main" {
  identifier            = "database-1"
  engine                = "mysql"
  engine_version        = "8.4.11"
  instance_class        = "db.t3.micro"
  storage_type          = "gp3"
  allocated_storage     = 20
  max_allocated_storage = 1000
  storage_encrypted     = true

  username                    = var.restore_snapshot_identifier == null ? "admin" : null
  manage_master_user_password = true
  snapshot_identifier         = var.restore_snapshot_identifier

  db_subnet_group_name       = "default-${data.aws_vpc.default.id}"
  vpc_security_group_ids     = [data.aws_security_group.default.id]
  publicly_accessible        = false
  multi_az                   = false
  copy_tags_to_snapshot      = true
  backup_retention_period    = 1
  auto_minor_version_upgrade = true
  deletion_protection        = false

  skip_final_snapshot       = false
  final_snapshot_identifier = "database-1-final-${var.final_snapshot_suffix}"

  lifecycle {
    ignore_changes = [snapshot_identifier, engine_version, manage_master_user_password]
  }
}

output "db_endpoint" {
  value = aws_db_instance.main.address
}

output "db_secret_arn" {
  value = aws_db_instance.main.master_user_secret[0].secret_arn
}
