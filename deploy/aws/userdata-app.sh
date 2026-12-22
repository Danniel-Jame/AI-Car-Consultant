#!/usr/bin/env bash
# cloud-init user-data for the P-088 app host (Ubuntu 24.04, ap-southeast-1).
# Installs Docker, AWS CLI v2, swap, backup cron and the SSM agent.
set -euxo pipefail
export DEBIAN_FRONTEND=noninteractive

apt-get update -y
apt-get install -y ca-certificates curl jq unzip

# ---- Docker CE + compose plugin (Docker's official apt repo) ----
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
. /etc/os-release
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${UBUNTU_CODENAME:-$VERSION_CODENAME} stable" \
  > /etc/apt/sources.list.d/docker.list
apt-get update -y
apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
systemctl enable --now docker

cat > /etc/docker/daemon.json <<'JSON'
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  }
}
JSON
systemctl restart docker

# ---- AWS CLI v2 ----
curl -fsSL https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip -o /tmp/awscliv2.zip
unzip -q -o /tmp/awscliv2.zip -d /tmp
/tmp/aws/install
rm -rf /tmp/awscliv2.zip /tmp/aws

# ---- 2 GB swap ----
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
cat > /etc/sysctl.d/99-p088.conf <<'CONF'
vm.swappiness=10
CONF
sysctl --system

# ---- Directories used by the host files ----
mkdir -p /opt/p088 /var/backups/p088

# ---- Nightly database backup: 19:00 UTC = 02:00 ICT (Asia/Bangkok) ----
cat > /etc/cron.d/p088-backup <<'CRON'
# P-088 nightly Postgres backup (pg_dump -> S3). 19:00 UTC = 02:00 ICT.
0 19 * * * root /opt/p088/backup.sh >> /var/log/p088-backup.log 2>&1
CRON
chmod 644 /etc/cron.d/p088-backup

# Ubuntu AMIs ship the SSM agent as a snap; make sure it runs.
snap start amazon-ssm-agent || true

touch /var/log/p088-bootstrap-done
