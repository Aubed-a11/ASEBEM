# ASEBEM

Application de l’Association des Stagiaires et Étudiants Béninois au Maroc : services aux membres (carte, adhésion, cotisation, demandes de service, cellule d’écoute) et réseau social privé (canaux, messages privés, fil d’actu, stories), avec assistant et jeux.

Ce dépôt suit le cahier technique v2. Les écarts et arbitrages sont listés dans [docs/DECISIONS.md](docs/DECISIONS.md).

## Contenu du dépôt

| Dossier | Contenu |
|---|---|
| `mobile/` | Application React Native (Expo, TypeScript) pour Android et iOS |
| `backend/` | Microservices Spring Boot 3 (Java 21), OpenFeign, Kafka, Eureka, passerelle |
| `infra/` | Docker Compose, Prometheus, Grafana, k6, manifestes Kubernetes |
| `.github/` | Intégration et déploiement continus (GitHub Actions), CodeQL, Dependabot |
| `docs/` | Architecture et patrons de conception, cycle DevOps, décisions |

## Démarrage rapide

### Application mobile seule (backend simulé intégré)

```bash
cd mobile
npm install
npx expo install --fix
npx expo start
```

Comptes de démonstration (mot de passe `Cotonou2026!`, code reçu par e-mail `123456`) :

| Matricule | Situation |
|---|---|
| ASEBEM-2026-0142 | Membre à jour, Rabat |
| ASEBEM-2025-0087 | Membre en retard : écrit seulement dans #général et en privé |
| ASEBEM-2024-0031 | Membre existant à activer (« Activer mon compte ») |
| ASEBEM-2023-0001 | Président : double authentification |

### Pile complète

```bash
docker compose -f infra/docker-compose.yml up -d --build
```

| Service | Adresse |
|---|---|
| Passerelle API | http://localhost:8080 |
| Grafana (admin / asebem) | http://localhost:3000 |
| Prometheus | http://localhost:9090 |
| Kafka UI | http://localhost:8090 |
| Annuaire Eureka | http://localhost:8761 |
| MailHog (e-mails de test) | http://localhost:8025 |

Pour brancher l’application mobile sur la pile : `EXPO_PUBLIC_API_MODE=http EXPO_PUBLIC_API_URL=http://<ip>:8080/api/v1 EXPO_PUBLIC_WS_URL=ws://<ip>:8080/ws/ npx expo start`.

## Tests

| Niveau | Mobile | Backend |
|---|---|---|
| Unitaires | `npm run test:unit` | `mvn test` (fichiers `*Test.java`) |
| Intégration | `npm run test:integration` | `mvn verify` (fichiers `*IT.java`, Testcontainers PostgreSQL et Kafka) |
| Bout en bout | `npm run test:e2e` (Maestro) | `mvn -Pe2e -pl e2e-tests verify` (pile Compose démarrée) |
| Charge | | `k6 run infra/k6/load.js` et `infra/k6/websocket.js` |

Le détail est dans [docs/DEVOPS.md](docs/DEVOPS.md).
