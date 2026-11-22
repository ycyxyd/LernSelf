#!/bin/bash
# LernSelf auf einem frischen Ubuntu-Server einrichten (z. B. Hetzner, Standort Deutschland).
# Vorher: Domain per A-Record auf die Server-IP zeigen lassen, Repo auf den Server holen (git clone).
# Aufruf im Repo:  sudo bash deploy/setup-server.sh
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v docker >/dev/null; then
  echo "Docker wird installiert ..."
  curl -fsSL https://get.docker.com | sh
fi

if [ ! -f .env ]; then
  cp .env.example .env
  secret=$(head -c 32 /dev/urandom | base64 | tr -d '/+=' | head -c 43)
  sed -i "s|^LERNSELF_SECRET=.*|LERNSELF_SECRET=$secret|" .env
  read -rp "Domain (z. B. lernen.example.de): " domain
  read -rp "Betreiber Name (Impressum): " op_name
  read -rp "Betreiber Anschrift (eine Zeile): " op_addr
  read -rp "Betreiber E-Mail: " op_mail
  read -rsp "ANTHROPIC_API_KEY (leer lassen = ohne KI): " key; echo
  sed -i "s|^DOMAIN=.*|DOMAIN=$domain|; s|^OPERATOR_NAME=.*|OPERATOR_NAME=$op_name|; s|^OPERATOR_ADDRESS=.*|OPERATOR_ADDRESS=$op_addr|; s|^OPERATOR_EMAIL=.*|OPERATOR_EMAIL=$op_mail|; s|^ANTHROPIC_API_KEY=.*|ANTHROPIC_API_KEY=$key|" .env
  sed -i "s|^LERNSELF_CORS=.*|LERNSELF_CORS=https://$domain,https://localhost,capacitor://localhost|" .env
  chmod 600 .env
  echo ".env angelegt. Weitere Einstellungen: nano deploy/.env"
fi

docker compose up -d --build
domain=$(grep -E '^DOMAIN=' .env | cut -d= -f2)
echo "Warte auf https://$domain ..."
for i in $(seq 1 60); do
  if curl -fsS "https://$domain/api/health" >/dev/null 2>&1; then ok=1; break; fi
  sleep 5
done
if [ "${ok:-0}" = 1 ]; then echo "LernSelf läuft: https://$domain"; else echo "Noch nicht erreichbar. Prüfen: docker compose logs"; fi

# tägliche Sicherung um 3:30 Uhr (30 Tage aufbewahrt)
line="30 3 * * * $(pwd)/backup.sh >> /var/log/lernself-backup.log 2>&1"
( crontab -l 2>/dev/null | grep -v 'lernself.*backup.sh' ; echo "$line" ) | crontab -

cat <<MSG

Nächste Schritte:
  Testkonto für die App-Prüfung:
    docker compose exec lernself python -m lernself review-account review@$domain <Passwort> <PIN>
  Android-Paket mit dieser Adresse bauen (auf dem PC):
    .\\mobile\\scripts\\release-android.ps1 -ApiBase https://$domain -VersionCode 1
MSG
