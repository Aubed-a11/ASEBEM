#!/usr/bin/env bash
# Envoie les identifiants des prestataires dans les secrets GitHub (contrôles CI sur vrais
# comptes) et dans le secret Kubernetes asebem-secrets. Les valeurs ne quittent pas ta
# machine autrement que vers GitHub et le cluster ; rien n'est affiché ni écrit dans le dépôt.
#
# Usage : infra/scripts/configurer-secrets.sh [fichier.env] [--github] [--cluster]
#         sans option : les deux. Prérequis : gh connecté, kubectl pointé sur le bon cluster.
set -euo pipefail

ENV_FILE="${1:-infra/scripts/secrets.env}"
shift || true
DO_GH=1; DO_K8S=1
if [[ $# -gt 0 ]]; then DO_GH=0; DO_K8S=0; for a in "$@"; do
  case "$a" in --github) DO_GH=1 ;; --cluster) DO_K8S=1 ;; *) echo "Option inconnue : $a" >&2; exit 2 ;; esac
done; fi

[[ -f "$ENV_FILE" ]] || { echo "Fichier introuvable : $ENV_FILE (copier secrets.exemple.env)" >&2; exit 1; }
set -a; # shellcheck disable=SC1090
source "$ENV_FILE"; set +a

REPO="${GITHUB_REPO:-Aubed-a11/ASEBEM}"
NAMESPACE="${K8S_NAMESPACE:-asebem}"

FCM_JSON=""
if [[ -n "${FCM_SERVICE_ACCOUNT_FILE:-}" ]]; then
  [[ -f "$FCM_SERVICE_ACCOUNT_FILE" ]] || { echo "Compte de service Firebase introuvable" >&2; exit 1; }
  FCM_JSON="$(cat "$FCM_SERVICE_ACCOUNT_FILE")"
  grep -q '"type": *"service_account"' <<<"$FCM_JSON" || { echo "Ce fichier n'est pas un compte de service Firebase" >&2; exit 1; }
fi

declare -A VALUES=(
  [FCM_PROJECT_ID]="${FCM_PROJECT_ID:-}" [FCM_SERVICE_ACCOUNT_JSON]="$FCM_JSON"
  [S3_ENDPOINT]="${S3_ENDPOINT:-}" [S3_REGION]="${S3_REGION:-}" [S3_BUCKET]="${S3_BUCKET:-}"
  [S3_ACCESS_KEY]="${S3_ACCESS_KEY:-}" [S3_SECRET_KEY]="${S3_SECRET_KEY:-}"
  [MOBILE_MONEY_BASE_URL]="${MOBILE_MONEY_BASE_URL:-}" [MOBILE_MONEY_API_KEY]="${MOBILE_MONEY_API_KEY:-}"
  [MOBILE_MONEY_WEBHOOK_SECRET]="${MOBILE_MONEY_WEBHOOK_SECRET:-}"
  [CARD_BASE_URL]="${CARD_BASE_URL:-}" [CARD_API_KEY]="${CARD_API_KEY:-}" [CARD_WEBHOOK_SECRET]="${CARD_WEBHOOK_SECRET:-}"
  [AI_BASE_URL]="${AI_BASE_URL:-}" [AI_API_KEY]="${AI_API_KEY:-}" [AI_MODEL]="${AI_MODEL:-}"
)

# Un connecteur dont les valeurs sont remplies passe en mode réel
[[ -n "${MOBILE_MONEY_API_KEY:-}" ]] && VALUES[MOBILE_MONEY_MODE]=http
[[ -n "${CARD_API_KEY:-}" ]] && VALUES[CARD_MODE]=http
[[ -n "${S3_ACCESS_KEY:-}" ]] && VALUES[STORAGE_MODE]=s3
[[ -n "${AI_API_KEY:-}" ]] && VALUES[AI_PROVIDER]=http

if [[ $DO_GH -eq 1 ]]; then
  echo "Secrets GitHub ($REPO)"
  for k in "${!VALUES[@]}"; do
    [[ "$k" == *_MODE || "$k" == AI_PROVIDER || -z "${VALUES[$k]}" ]] && continue
    printf '%s' "${VALUES[$k]}" | gh secret set "$k" --repo "$REPO" >/dev/null  # valeur lue sur l'entrée standard
    echo "  $k"
  done
fi

if [[ $DO_K8S -eq 1 ]]; then
  echo "Secret Kubernetes asebem-secrets ($NAMESPACE)"
  args=()
  for k in "${!VALUES[@]}"; do [[ -n "${VALUES[$k]}" ]] && args+=("--from-literal=$k=${VALUES[$k]}"); done
  # Les secrets déjà présents (JWT, base de données) sont conservés : on fusionne
  data="$(kubectl create secret generic tmp "${args[@]}" --dry-run=client -o jsonpath='{.data}')"
  printf '{"data":%s}' "$data" | kubectl -n "$NAMESPACE" patch secret asebem-secrets --type merge --patch-file /dev/stdin >/dev/null
  echo "  ${#args[@]} valeurs fusionnées ; redémarrage des services concernés"
  kubectl -n "$NAMESPACE" rollout restart deployment/member deployment/notification deployment/assistant >/dev/null
fi
echo "Terminé. Les contrôles sur vrais comptes tourneront à la prochaine CI."
