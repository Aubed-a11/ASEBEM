# Cycle DevOps

## Les étapes

| Étape | Outil | Fichier |
|---|---|---|
| Planifier | Lots du cahier (§21), demandes de fusion avec gabarit | `.github/pull_request_template.md` |
| Coder | Monorepo mobile et backend, conventions du cahier (§19.3) | `mobile/`, `backend/` |
| Construire | Maven, Expo EAS, une image Docker par module | `backend/Dockerfile`, `mobile/eas.json` |
| Tester | 4 niveaux de tests, voir plus bas | `.github/workflows/ci.yml` |
| Sécuriser | Trivy, Gitleaks, CodeQL, Dependabot | `.github/workflows/*.yml`, `.github/dependabot.yml` |
| Publier | Images dans GitHub Container Registry à chaque fusion sur `main` | job `images` |
| Déployer | Étiquette `v*` : images versionnées, Kubernetes, builds mobiles | `.github/workflows/cd.yml`, `infra/k8s/` |
| Exploiter | Sondes de santé, mise à l’échelle automatique, sauvegardes (§20) | `infra/k8s/*.yaml` |
| Surveiller | Prometheus, alertes, tableau de bord Grafana | `infra/prometheus/`, `infra/grafana/` |

## Les 4 niveaux de tests

1. **Tests unitaires.** Les règles métier, sans framework ni réseau. Mobile : `mobile/src/domain/__tests__`. Backend : `*Test.java` dans chaque service (statuts D-01, machine d’état des paiements, jeton de carte, politique d’écriture, chaîne de filtres, moteur Adji, heures calmes, mots de passe, codes).
2. **Tests d’intégration.** Les briques réelles assemblées. Backend : `MembershipFlowIT` démarre PostgreSQL et Kafka avec Testcontainers et vérifie le parcours complet d’adhésion, l’attribution du matricule, les deux reçus et la publication des événements. Mobile : `mobile/src/api/__tests__` rejoue les parcours sur le backend simulé.
3. **Tests de bout en bout.** Toute la pile Docker Compose, à travers la passerelle : `backend/e2e-tests` (REST Assured, codes lus dans MailHog). Mobile : parcours Maestro dans `mobile/.maestro`.
4. **Tests de charge.** k6 : `infra/k6/load.js` (95e centile sous 300 ms), `infra/k6/websocket.js` (1 000 connexions simultanées), `infra/k6/smoke.js` exécuté à chaque CI.

## Surveillance

Chaque service expose `/actuator/prometheus`. Le tableau de bord « ASEBEM : vue d’ensemble » est chargé automatiquement dans Grafana :

| Panneau | Mesure |
|---|---|
| Services disponibles | `up` |
| Paiements validés, signalements, questions à l’assistant | Compteurs métier `asebem_*` |
| Requêtes par seconde, 95e centile, erreurs 5xx | `http_server_requests_seconds_*` |
| Événements publiés vers Kafka | `asebem_outbox_published_total` |
| Connexions, décisions du filtre | `asebem_login_total`, `asebem_moderation_filter_total` |
| Mémoire JVM, disjoncteurs ouverts | `jvm_memory_used_bytes`, `resilience4j_circuitbreaker_state` |

Alertes (`infra/prometheus/alerts.yml`) : service indisponible plus de 2 minutes (§20.3), latence élevée, outbox bloquée, menace signalée.

## Secrets à configurer dans GitHub

| Secret | Usage |
|---|---|
| `KUBECONFIG_B64` | Accès au cluster pour le déploiement |
| `EXPO_TOKEN` | Builds Android et iOS avec EAS |

Les secrets applicatifs (`JWT_SECRET`, `INTERNAL_TOKEN`, `CARD_SECRET`, `DB_PASSWORD`, `PAYMENT_WEBHOOK_SECRET`) vont dans le coffre de secrets du cluster, jamais dans le dépôt.

## Brancher les services externes

Chaque connecteur garde un mode démo par défaut. Le passage au service réel se fait par variables d'environnement, sans changer de code.

| Service | Service backend | Variables à renseigner |
|---|---|---|
| Paiement Mobile Money | `member-service` (`HttpPaymentGateway`) | `MOBILE_MONEY_MODE=http`, `MOBILE_MONEY_BASE_URL`, `MOBILE_MONEY_API_KEY`, `MOBILE_MONEY_WEBHOOK_SECRET` |
| Paiement par carte | `member-service` (`HttpPaymentGateway`) | `CARD_MODE=http`, `CARD_BASE_URL`, `CARD_API_KEY`, `CARD_WEBHOOK_SECRET` |
| Stockage des fichiers | `member-service` (`S3FileStorage`) | `STORAGE_MODE=s3`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` |
| Notifications push | `notification-service` (`FcmPushSender`) | `FCM_PROJECT_ID`, `FCM_SERVICE_ACCOUNT_JSON` |
| Assistant | `assistant-service` (`HttpLanguageModel`) | `AI_PROVIDER=http`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` |
| Recherche vectorielle | `assistant-service` (`HttpEmbeddings`) | `AI_EMBEDDINGS_ENABLED=true`, `AI_EMBEDDINGS_MODEL` |

Pour le paiement, les chemins et les noms de champs du prestataire retenu se règlent aussi par configuration (`create-path`, `verify-path`, `checkout-url-field`, `status-field`, `amount-field`, `paid-value`). Le montant confirmé par le prestataire doit être exactement le total attendu ; sinon, rien n'est validé.

Pour les notifications push, l'application enregistre le jeton du téléphone sur `POST /api/v1/devices/push-token`. Les alertes de menace partent sur le sujet Firebase `moderateurs`.
