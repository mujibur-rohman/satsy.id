#!/usr/bin/env bash
# Prepare Satsy on a shared Ubuntu host without restarting Docker or other apps.
# Run as the deployment user with sudo, then reconnect for docker group access.
set -euo pipefail
command -v docker >/dev/null
docker compose version >/dev/null
command -v python3 >/dev/null
command -v rsync >/dev/null
command -v flock >/dev/null
sudo systemctl is-active --quiet caddy
sudo test -d /etc/caddy/sites-enabled
# The existing Caddyfile must already import the site's directory.
sudo grep -q 'import /etc/caddy/sites-enabled/\*' /etc/caddy/Caddyfile
sudo usermod -aG docker "$USER"
sudo install -d -o "$USER" -g "$(id -gn)" -m 700 /opt/satsy /opt/satsy/env /opt/satsy/backups
# Per-container log rotation is declared in Compose. No daemon restart needed.
# Schedule explicitly in Jakarta time; preserve the host's existing timezone.
sudo tee /etc/systemd/system/satsy-backup.service >/dev/null <<EOF
[Unit]
Description=Satsy encrypted offsite database backup
After=docker.service network-online.target
Wants=network-online.target
[Service]
Type=oneshot
User=$USER
SupplementaryGroups=docker
WorkingDirectory=/opt/satsy
ExecStart=/bin/bash /opt/satsy/backup.sh
TimeoutStartSec=15min
UMask=0077
EOF
sudo tee /etc/systemd/system/satsy-backup.timer >/dev/null <<'EOF'
[Unit]
Description=Daily Satsy backup at 02:00 Jakarta
[Timer]
OnCalendar=*-*-* 02:00:00 Asia/Jakarta
Persistent=true
[Install]
WantedBy=timers.target
EOF
sudo systemctl daemon-reload
# Enable only. Start the timer after the first successful deployment/backup.
sudo systemctl enable satsy-backup.timer
printf '%s\n' 'Host prepared. Upload production env files (mode 600), deploy, verify backup, then start satsy-backup.timer.'
