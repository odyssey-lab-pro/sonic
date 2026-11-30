data "aws_db_instance" "main" {
  db_instance_identifier = "database-1"
}

resource "aws_vpc_security_group_ingress_rule" "rds_from_cluster" {
  security_group_id            = tolist(data.aws_db_instance.main.vpc_security_groups)[0]
  referenced_security_group_id = aws_eks_cluster.this.vpc_config[0].cluster_security_group_id
  ip_protocol                  = "tcp"
  from_port                    = 3306
  to_port                      = 3306
  description                  = "MySQL from ${var.cluster_name} nodes"
}
