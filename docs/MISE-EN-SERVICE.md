# Mise en service des prestataires

Tout le code est prêt : chaque connecteur passe du mode démo au service réel dès que ses identifiants sont fournis. Il reste trois actions qui demandent les comptes de l'association. Compter environ une heure, hors délais de validation des prestataires.

## 1. Firebase (notifications push)

Avec le compte Google de l'association, sur console.firebase.google.com :

1. **Ajouter un projet**, nommé `asebem`. Google Analytics n'est pas nécessaire.
2. **Ajouter une app Android**, nom de package `ma.asebem.app`. Télécharger `google-services.json`.
3. **Ajouter une app iOS**, bundle ID `ma.asebem.app`. Télécharger `GoogleService-Info.plist`. Pour iOS, il faut aussi téléverser une clé APNs (compte Apple Developer, rubrique Keys) dans *Paramètres du projet, Cloud Messaging*.
4. *Paramètres du projet, Comptes de service* : **Générer une nouvelle clé privée**. Ce fichier JSON donne le droit d'envoyer des notifications au nom de l'association : le garder hors du dépôt, hors des messageries, et le supprimer de l'ordinateur une fois les secrets configurés.
5. Noter l'**ID du projet** (affiché dans les paramètres, par exemple `asebem-1a2b3`).

## 2. Choix des prestataires (décision du Bureau)

Le code accepte tout prestataire qui respecte ces contrats. Les critères à vérifier avant de signer :

| Service | Exigences techniques | Points à faire valider |
|---|---|---|
| Paiement Mobile Money et carte | API REST : création d'une session de paiement qui renvoie une URL, consultation du statut par référence, webhook signé HMAC, devise MAD, environnement bac à sable | frais par transaction, délai de reversement, pièces exigées pour une association |
| Stockage des fichiers | API compatible S3 avec URL signées, compartiment privé, hébergement compatible loi 09‑08 | coût au Go, localisation des données |
| Assistant | API compatible `/chat/completions` et `/embeddings` (384 dimensions) | coût par requête, non‑réutilisation des données envoyées |

Si l'API de paiement retenue nomme ses champs autrement (`checkoutUrl`, `status`, `amount`), seuls les réglages de `HttpPaymentGateway.Settings` changent, pas le code.

## 3. Envoi des identifiants

Sur la machine d'un membre du Bureau, avec `gh` connecté au dépôt et `kubectl` pointé sur le cluster :

```bash
cp infra/scripts/secrets.exemple.env infra/scripts/secrets.env
# remplir secrets.env, avec FCM_SERVICE_ACCOUNT_FILE = chemin du JSON Firebase
infra/scripts/configurer-secrets.sh                # GitHub et cluster
infra/scripts/configurer-secrets.sh infra/scripts/secrets.env --github   # GitHub seul
```

Le script n'affiche aucune valeur, ne remplit que ce qui est renseigné, passe les connecteurs concernés en mode réel et redémarre les trois services. `secrets.env` est ignoré par Git. À la CI suivante, les contrôles sur vrais comptes s'exécutent au lieu d'être ignorés.

## 4. Build de l'app avec les push

```bash
cd mobile
npx eas-cli login                       # compte Expo de l'association
npx eas-cli init                        # relie le projet, une seule fois
npx eas-cli env:create --environment development --name GOOGLE_SERVICES_JSON --type file --value ./chemin/google-services.json --visibility secret
npx eas-cli env:create --environment development --name GOOGLE_SERVICE_INFO_PLIST --type file --value ./chemin/GoogleService-Info.plist --visibility secret
npm install
npm run build:dev -- --platform android
```

Refaire les deux `env:create` pour les environnements `preview` et `production`. Le profil `development` pointe sur l'API de recette. Installer l'APK produit sur un téléphone, se connecter : le jeton est enregistré, et une cotisation validée ou une annonce déclenche une notification.
