#!/usr/bin/env bash
# cloud-init user-data for the P-088 GitHub Actions runner host
# (Ubuntu 24.04, ap-southeast-1). Does NOT register the runner: registration
# needs a one-hour token and is done by hand after bootstrap.
set -euxo pipefail
export DEBIAN_FRONTEND=noninteractive

apt-get update -y
apt-get install -y ca-certificates curl jq unzip build-essential libpq-dev git

# ---- Docker CE + buildx + compose plugin (Docker's official apt repo) ----
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
. /etc/os-release
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${UBUNTU_CODENAME:-$VERSION_CODENAME} stable" \
  > /etc/apt/sources.list.d/docker.list
apt-get update -y
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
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

# ---- Runner user, in the docker group ----
if ! id ghrunner >/dev/null 2>&1; then
  useradd --create-home --shell /bin/bash --groups docker ghrunner
fi

# ---- 4 GB swap ----
if [ ! -f /swapfile ]; then
  fallocate -l 4G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=4096
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
cat > /etc/sysctl.d/99-p088.conf <<'CONF'
vm.swappiness=10
CONF
sysctl --system

# ---- Latest GitHub Actions runner (linux-x64), not registered ----
RUNNER_TAG="$(curl -fsSL https://api.github.com/repos/actions/runner/releases/latest | jq -er '.tag_name')"
RUNNER_VERSION="${RUNNER_TAG#v}"
curl -fsSL -o /tmp/actions-runner.tar.gz \
  "https://github.com/actions/runner/releases/download/v${RUNNER_VERSION}/actions-runner-linux-x64-${RUNNER_VERSION}.tar.gz"
mkdir -p /home/ghrunner/actions-runner
tar -xzf /tmp/actions-runner.tar.gz -C /home/ghrunner/actions-runner
/home/ghrunner/actions-runner/bin/installdependencies.sh
chown -R ghrunner:ghrunner /home/ghrunner/actions-runner
rm -f /tmp/actions-runner.tar.gz

# ---- Nightly docker garbage collection ----
cat > /etc/cron.d/docker-prune <<'CRON'
# P-088 runner: drop images older than 48h and unused volumes nightly (20:00 UTC).
0 20 * * * root docker system prune -af --filter "until=48h" && docker volume prune -f
CRON
chmod 644 /etc/cron.d/docker-prune

# Ubuntu AMIs ship the SSM agent as a snap; make sure it runs.
snap start amazon-ssm-agent || true

touch /var/log/runner-bootstrap-done
