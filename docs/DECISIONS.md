# Décisions d’arbitrage

Ces décisions lèvent les incohérences relevées dans le cahier technique v2. Elles sont appliquées dans le code et doivent être validées par le Bureau national.

## D-01 · Membre en retard (règle R5 et tableau des états)

Le cahier se contredisait : R5 parlait de perte d’écriture au bout de 6 mois, alors que le tableau limitait l’écriture dès l’expiration.

Règle retenue, unique pour tout le système :

| Période | État | Lecture | Écriture |
|---|---|---|---|
| Cotisation valide | À jour | Partout | Partout |
| Expirée depuis moins de 6 mois | En retard | Partout | Canal #général et messages privés uniquement |
| Expirée depuis plus de 6 mois | Inactif | Profil, paiement, contenus publics | Aucune |

Code : `mobile/src/domain/membership.ts`, `backend/services/member-service/.../MemberStatusPolicy.java`.

## D-02 · Canal unique (R9) et urgences (R4) dès la première version

R9 interdit au Bureau de répondre sur les numéros personnels, mais les demandes de service n’arrivaient qu’au lot 6.

Décision : une version simple des demandes de service, la page Urgence et la cellule d’écoute sont livrées dès la première version. L’urgence et la cellule d’écoute restent ouvertes à tout compte non radié, quel que soit l’état de la cotisation.

## D-03 · Jeton WebSocket hors de l’URL

Le cahier passait le jeton JWT dans l’URL (`?token=`), ce qui l’expose dans les journaux.

Décision : le client demande un ticket à usage unique valable 30 secondes (`POST /api/v1/realtime/ticket/`), puis ouvre `wss://api.asebem.ma/ws/?ticket=...`. Le serveur invalide le ticket dès sa première utilisation.

## D-04 · Confidentialité des messages privés

Les messages privés ne sont pas chiffrés de bout en bout. Cette règle est écrite dans la charte et affichée en tête de chaque conversation privée.

## D-05 · Vocabulaire

« Cahier v1 » désigne l’ancien document. « Première version » désigne la première version publique de l’application (lots 1 à 4).

## D-06 · Architecture backend

À la demande du porteur de projet, le monolithe Django du cahier est remplacé par des microservices Spring Boot. Les appels synchrones entre services passent par OpenFeign, protégés par Resilience4j. Les événements asynchrones passent par Kafka, avec le patron Transactional Outbox. Les règles métier du cahier sont conservées à l’identique.

## D-07 · Design

Aucun tiret long dans les textes affichés (vérifié en CI par `npm run check:copy`). Aucune animation de transition. Aucune iconographie de type robot ou étincelle : l’assistant s’appelle simplement « Assistant ».
