#!/bin/bash
set -euo pipefail

VERSION=3.16.0
DIR=/opt/prometheus
GET=/opt/elasticbeanstalk/bin/get-config

URL=$($GET environment -k PROM_REMOTE_WRITE_URL 2>/dev/null || true)
ENV_NAME=$($GET environment -k ENV_NAME 2>/dev/null || true)
if [ -z "$URL" ] || [ -z "$ENV_NAME" ]; then
  echo "PROM_REMOTE_WRITE_URL or ENV_NAME not set, skipping Prometheus agent"
  exit 0
fi

if ! "$DIR/prometheus" --version 2>/dev/null | grep -q "version $VERSION "; then
  NAME=prometheus-$VERSION.linux-amd64
  BASE=https://github.com/prometheus/prometheus/releases/download/v$VERSION
  TMP=$(mktemp -d)
  curl -fsSL -o "$TMP/$NAME.tar.gz" "$BASE/$NAME.tar.gz"
  curl -fsSL -o "$TMP/sha256sums.txt" "$BASE/sha256sums.txt"
  (cd "$TMP" && grep " $NAME.tar.gz\$" sha256sums.txt | sha256sum -c -)
  mkdir -p "$DIR"
  tar -xzf "$TMP/$NAME.tar.gz" -C "$DIR" --strip-components=1 "$NAME/prometheus"
  rm -rf "$TMP"
fi

cat > "$DIR/prometheus.yml" <<EOF
global:
  scrape_interval: 30s
  external_labels:
    env: $ENV_NAME
scrape_configs:
  - job_name: sonic
    static_configs:
      - targets: ['localhost:8080']
remote_write:
  - url: $URL
    sigv4:
      region: us-east-1
EOF

cat > /etc/systemd/system/prometheus-agent.service <<EOF
[Unit]
Description=Prometheus agent
After=network-online.target

[Service]
DynamicUser=yes
StateDirectory=prometheus-agent
ExecStart=$DIR/prometheus --agent --config.file=$DIR/prometheus.yml --storage.agent.path=/var/lib/prometheus-agent
Restart=always

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable prometheus-agent
systemctl restart prometheus-agent
