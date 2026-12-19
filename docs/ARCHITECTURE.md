# Architecture et patrons de conception

## Vue d’ensemble

```
Application mobile (Expo)                 Espace Bureau (web, à venir)
        │ HTTPS REST            │ WSS (ticket à usage unique)
        ▼                       ▼
┌───────────────────── Passerelle API (Spring Cloud Gateway) ─────────────────────┐
│ jeton JWT vérifié, /internal bloqué, limites de débit Redis, disjoncteur, CORS    │
└───────┬──────────┬──────────┬───────────┬────────────┬────────────┬──────────────┘
        ▼          ▼          ▼           ▼            ▼            ▼
   identité    membres     social     modération   assistant      jeux
     │   ▲        ▲  │      │  │  ▲        ▲           │
     │   └ OpenFeign ┘      │  └ OpenFeign ┘           │      (appels synchrones)
     ▼                      ▼                           ▼
 ═══════════════════════ Kafka (événements asynchrones) ══════════════════════════
                                   ▼
                             notifications (e-mail, push)
 Eureka (annuaire) · PostgreSQL (une base par service) · Redis · Prometheus · Grafana
```

| Service | Port | Responsabilités (cahier) |
|---|---|---|
| `api-gateway` | 8080 | Point d’entrée unique, routage, sécurité périmétrique |
| `discovery-server` | 8761 | Annuaire Eureka utilisé par OpenFeign et la passerelle |
| `identity-service` | 8081 | Connexion par matricule, codes, double authentification, jetons, charte, tickets WebSocket (§7) |
| `member-service` | 8082 | Dossier membre, adhésion 200 DH, cotisation 100 DH, paiements, reçus, carte et QR (§12) |
| `social-service` | 8083 | Canaux, messages, messages privés, contacts, fil d’actu, stories, temps réel (§8) |
| `moderation-service` | 8084 | Filtre à l’envoi, signalements, file, sanctions, recours (§9) |
| `notification-service` | 8085 | E-mail et push à partir des événements, heures calmes (§13) |
| `assistant-service` | 8086 | Recherche augmentée sur les textes officiels, quotas, garde-fous (§10) |
| `games-service` | 8087 | Quiz, Adji, pronostics, points, Coupe des villes (§11) |

## Synchrone et asynchrone

| Besoin | Mode | Outil | Exemple |
|---|---|---|---|
| Une réponse est nécessaire pour continuer | Synchrone | OpenFeign + Resilience4j | Le service social demande le statut du membre avant d’accepter un message ; le service identité crée le dossier membre à l’inscription |
| Prévenir les autres services qu’un fait a eu lieu | Asynchrone | Kafka + outbox transactionnelle | Paiement validé, matricule attribué, message publié, sanction appliquée |
| Pousser une nouveauté vers les téléphones | Asynchrone | WebSocket + Redis pub/sub | Nouveau message, réaction, demande de contact, sanction |

Chaque client OpenFeign a un repli (`FallbackFactory`). Exemple : si la modération ne répond pas, le message part quand même mais est marqué « à vérifier » ; si le service membres ne répond pas, l’inscription échoue proprement avec un code 503.

Chaque événement est d’abord écrit dans la table `outbox_event` dans la même transaction que la donnée métier, puis relayé vers Kafka. Les consommateurs sont idempotents (référence unique, clé source des points, statut déjà payé).

## Patrons de conception utilisés

### Patrons d’architecture

| Patron | Où | Pourquoi |
|---|---|---|
| Microservices | `backend/services/*` | Équipes et déploiements indépendants par domaine |
| Hexagonal (ports et adaptateurs) | `*/domain` sans dépendance Spring ; ports `PaymentProviderGateway`, `LanguageModel`, `KnowledgeRetriever` | Règles métier testables sans base ni réseau |
| API Gateway | `platform/api-gateway` | Une seule adresse publique, sécurité centralisée |
| Service Discovery | `platform/discovery-server` | OpenFeign résout les instances par leur nom |
| Database per Service | `infra/postgres/init.sql` | Aucun service ne lit la base d’un autre |
| Event Driven, Publish Subscribe | `common/event`, écouteurs `@KafkaListener` | Couplage faible entre services |
| Transactional Outbox | `common/outbox` | Aucun événement perdu si Kafka est indisponible |
| Circuit Breaker | Replis OpenFeign, filtre de la passerelle | Une panne ne se propage pas |
| Cache Aside | `social/application/AccessService` | Statut du membre mis en cache, invalidé par Kafka |
| Dead Letter Queue | `NotificationServiceApplication.kafkaErrorHandler` | Les messages en échec sont isolés après 3 essais |
| CQRS léger | Vues `MessageView`, `postView` séparées des écritures | Lectures optimisées, écritures validées |
| Backend for Frontend | `mobile/src/api/httpRoutes.ts` | L’application assemble les réponses de plusieurs services |

### Patrons de conception (GoF et assimilés)

| Patron | Où | Rôle |
|---|---|---|
| Strategy | `MembershipPeriodStrategy` (fixe ou glissante), `KnowledgeRetriever` (plein texte ou vectoriel) | Changer une règle par configuration |
| State | `PaymentStatus` | Transitions de paiement contrôlées : initié, en attente, payé, rejeté, remboursé |
| Factory | `PaymentGatewayRegistry`, `SenderFactory`, `MembershipPeriodStrategy.of` | Choisir l’implémentation selon le contexte |
| Adapter | `SandboxPaymentGateway`, `HttpLanguageModel`, `ExtractiveModel`, `PushSender`, clients Feign | Isoler les fournisseurs externes |
| Facade | `MembershipFacade`, `EventPublisher` | Un point d’entrée simple pour des cas d’usage riches |
| Decorator | `RateLimitedSender` → `ModeratedSender` → `PersistingSender` | Empiler débit, modération et persistance à l’envoi d’un message |
| Chain of Responsibility | `ContentFilter` : termes interdits, menaces, liens, doublons | Filtre automatique extensible (§9.2) |
| Command | `ModerationCommand` (avertir, suspendre, masquer, supprimer, proposer la radiation) | Chaque décision est un objet motivé et journalisé |
| Template Method | `NotificationSender` | Algorithme d’envoi fixe, canaux spécialisés |
| Observer, Mediator | `RealtimeHub` | Sessions WebSocket abonnées à des groupes, diffusion multi instances |
| Proxy | `JwtGatewayFilter`, clients OpenFeign | Contrôle d’accès et appel distant transparent |
| Repository | Interfaces Spring Data | Accès aux agrégats |
| Value Object | `Matricule`, `Money`, `Period` | Valeurs immuables validées à la construction |
| Builder | Jetons JWT (`Jwts.builder`), `SimpleMailMessage` | Construction lisible d’objets complexes |
| Singleton | Beans Spring | Une instance partagée par service |
| Immutable state | `AdjiEngine.State` | Chaque coup produit un nouvel état, rejouable et testable |

## Côté mobile

| Couche | Dossier | Contenu |
|---|---|---|
| Domaine | `mobile/src/domain` | Règles du cahier en fonctions pures, testées sans React Native |
| Accès aux données | `mobile/src/api` | Contrat `Api`, client HTTP et WebSocket, backend simulé |
| État | `mobile/src/state` | Session (Zustand), cache des requêtes (TanStack Query) |
| Présentation | `mobile/src/screens`, `components`, `theme` | Écrans, composants, jetons « Nuit de Cotonou » |
