#!/usr/bin/env bash
#
# Menyiapkan VPS kosong. Dijalankan SEKALI, sebagai user biasa dengan sudo:
#
#   scp deploy/vps-bootstrap.sh ubuntu@43.157.211.213:~
#   ssh ubuntu@43.157.211.213 'bash ~/vps-bootstrap.sh'
#
# Aman dijalankan ulang — setiap langkah memeriksa keadaan lebih dulu.
#
# Skrip ini SENGAJA TIDAK mematikan login password. Mematikannya dari dalam
# skrip berarti satu kesalahan kecil mengunci satu-satunya jalan masuk ke
# mesin. Langkahnya ada di akhir keluaran, dikerjakan manual, setelah login
# dengan kunci terbukti jalan di sesi terpisah.

set -euo pipefail

log() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }

# ---- 1. paket & pembaruan otomatis -------------------------------------------
log "Memperbarui paket"
sudo apt-get update -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get upgrade -y -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq \
  ca-certificates curl gnupg rsync unattended-upgrades

log "Mengaktifkan patch keamanan otomatis"
sudo dpkg-reconfigure -f noninteractive unattended-upgrades

# ---- 2. zona waktu -----------------------------------------------------------
# Supaya cron backup dan stempel waktu log terbaca sejalan dengan TZ yang sudah
# dipasang kontainer.
log "Zona waktu → Asia/Jakarta"
sudo timedatectl set-timezone Asia/Jakarta

# ---- 3. firewall -------------------------------------------------------------
# Catatan penting: UFW TIDAK menjaga port yang dipetakan Docker. Docker menulis
# aturannya sendiri ke rantai DOCKER-USER, yang dievaluasi lebih dulu. Itulah
# sebabnya docker-compose.prod.yml tidak memetakan satu pun port selain milik
# Caddy — bukan karena UFW dianggap cukup.
log "Firewall"
sudo apt-get install -y -qq ufw
sudo ufw --force reset >/dev/null
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp   comment 'ssh'
sudo ufw allow 80/tcp   comment 'http — ACME challenge & redirect'
sudo ufw allow 443/tcp  comment 'https'
sudo ufw --force enable
sudo ufw status verbose

# ---- 4. Docker ---------------------------------------------------------------
if ! command -v docker >/dev/null 2>&1; then
  log "Memasang Docker Engine"
  sudo install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
    | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  sudo chmod a+r /etc/apt/keyrings/docker.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
  sudo apt-get update -qq
  sudo apt-get install -y -qq \
    docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  sudo usermod -aG docker "$USER"
else
  log "Docker sudah ada: $(docker --version)"
fi

# ---- 5. rotasi log Docker ----------------------------------------------------
# Log JSON bawaan tidak pernah dirotasi. Di mesin yang menjalankan sepuluh
# kontainer, itu memakan 40 GB dalam hitungan bulan dan tidak ada yang sadar
# sampai disk penuh dan PostgreSQL berhenti menulis.
log "Rotasi log Docker"
sudo mkdir -p /etc/docker
sudo tee /etc/docker/daemon.json >/dev/null <<'JSON'
{
  "log-driver": "local",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
JSON
sudo systemctl restart docker

# ---- 6. swappiness -----------------------------------------------------------
# Swap 1.9 GB sudah ada dan berguna sebagai jaring pengaman, tapi proses aktif
# yang ter-swap berarti pengingat telat — dan pengingat telat adalah cacat
# produk, bukan gangguan kecil.
log "vm.swappiness=10"
echo 'vm.swappiness=10' | sudo tee /etc/sysctl.d/99-satsy.conf >/dev/null
sudo sysctl -q --system

# ---- 7. struktur direktori ---------------------------------------------------
log "Menyiapkan /opt/satsy"
sudo mkdir -p /opt/satsy/{env,backups}
sudo chown -R "$USER":"$USER" /opt/satsy
chmod 700 /opt/satsy/env

# ---- 8. cron backup ----------------------------------------------------------
log "Cron backup harian 02:00"
CRON='0 2 * * * /opt/satsy/backup.sh >> /var/log/satsy-backup.log 2>&1'
sudo touch /var/log/satsy-backup.log
sudo chown "$USER":"$USER" /var/log/satsy-backup.log
( crontab -l 2>/dev/null | grep -v 'satsy/backup.sh' || true; echo "$CRON" ) | crontab -

# ---- selesai -----------------------------------------------------------------
ARCH="$(uname -m)"
case "$ARCH" in
  x86_64)  WAHA_IMAGE='devlikeapro/waha:noweb' ;;
  aarch64) WAHA_IMAGE='devlikeapro/waha:noweb-arm' ;;
  *)       WAHA_IMAGE="TIDAK DIKENALI ($ARCH) — periksa manual" ;;
esac

cat <<TXT

$(printf '\033[1m')Selesai.$(printf '\033[0m')

Arsitektur mesin: $ARCH
  → WAHA_IMAGE=$WAHA_IMAGE   (isikan ke /opt/satsy/.env)

Yang masih harus dikerjakan manual, berurutan:

  1. Keluar dan masuk lagi supaya keanggotaan grup docker berlaku:
       exit && ssh $USER@\$(hostname -I | awk '{print \$1}')
       docker run --rm hello-world

  2. Salin deploy/env-example/*.env ke /opt/satsy/, isi nilainya:
       compose.env  → /opt/satsy/.env
       api.env      → /opt/satsy/env/api.env
       postgres.env → /opt/satsy/env/postgres.env
       waha.env     → /opt/satsy/env/waha.env
       chmod 600 /opt/satsy/env/*.env /opt/satsy/.env

  3. Pasang kunci SSH untuk diri sendiri dan untuk GitHub Actions,
     lalu MATIKAN login password — tapi hanya setelah login dengan kunci
     terbukti jalan di jendela terminal KEDUA yang masih terbuka:

       sudo sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/' \\
         /etc/ssh/sshd_config
       sudo sed -i 's/^#\?PermitRootLogin.*/PermitRootLogin no/' \\
         /etc/ssh/sshd_config
       sudo systemctl reload ssh

     Jangan tutup sesi pertama sebelum sesi kedua berhasil masuk.

  4. Deploy pertama dijalankan manual, bukan lewat pipeline —
     lihat docs/08-deployment.md bagian 11.

TXT
