#!/usr/bin/env bash
# Recette temporaire dans GitHub Codespaces : démarre toute la pile et rend publique
# la seule passerelle (port 8080). Lancé automatiquement à l'ouverture du codespace.
# Secrets Codespaces facultatifs : FCM_PROJECT_ID, FCM_SERVICE_ACCOUNT_JSON (push réel).
set -euo pipefail
cd "$(dirname "$0")/../.."

# Secrets aléatoires propres à ce codespace : l'API est publique, pas de secret par défaut
SECRETS=.recette-secrets.env
if [[ ! -f $SECRETS ]]; then
  {
    echo "JWT_SECRET=$(openssl rand -hex 32)"
    echo "INTERNAL_TOKEN=$(openssl rand -hex 24)"
    echo "CARD_SECRET=$(openssl rand -hex 32)"
    echo "PAYMENT_WEBHOOK_SECRET=$(openssl rand -hex 24)"
    echo "DB_PASSWORD=$(openssl rand -hex 16)"
  } > $SECRETS
  chmod 600 $SECRETS
fi
set -a; source $SECRETS; set +a

[[ -n "${FCM_PROJECT_ID:-}" ]] && echo "Firebase : projet $FCM_PROJECT_ID" || echo "Firebase non configuré : push en mode journal"

echo "Construction et démarrage de la pile (15 à 25 minutes la première fois)..."
docker compose -f infra/docker-compose.yml up -d --build

echo "Attente de la passerelle..."
for _ in $(seq 1 120); do
  curl -fs http://localhost:8080/actuator/health >/dev/null 2>&1 && break
  sleep 10
done
echo "Attente de l'enregistrement des 8 services..."
for _ in $(seq 1 60); do
  n=$(curl -fs -H 'Accept: application/json' http://localhost:8761/eureka/apps 2>/dev/null | grep -o '"name":"[A-Z-]*"' | sort -u | wc -l || echo 0)
  [[ "$n" -ge 8 ]] && break
  sleep 10
done

if [[ -n "${CODESPACE_NAME:-}" ]]; then
  gh codespace ports visibility 8080:public -c "$CODESPACE_NAME" >/dev/null 2>&1 || true
  BASE="https://${CODESPACE_NAME}-8080.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
  echo
  echo "API publique : $BASE/api/v1"
  echo "WebSocket    : ${BASE/https/wss}/ws/"
  echo "$BASE/api/v1" > .recette-url
fi
echo "Recette prête."
