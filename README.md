# ResourceShare

ResourceShare est une application de location de matériel entre entreprises. Un seul compte entreprise permet de louer du matériel, de publier des ressources et de répondre à des besoins. Le catalogue public est accessible sans compte. L’administration dispose d’un espace distinct.

## Démarrage avec Docker

Installez Docker Desktop sous Windows ou macOS, ou Docker Engine avec le module Compose v2 sous Linux. La configuration utilise des conteneurs Linux sur x86-64 et ARM64. Démarrez Docker et lancez cette commande à la racine du dépôt.

```sh
docker compose up --build --wait
```

Ouvrez [ResourceShare dans votre navigateur](http://localhost:8080). Docker configure MySQL, installe le schéma et charge les comptes et données de démonstration au premier démarrage. Les comptes sont listés dans la section [Démonstration](#démonstration).

La base MySQL s’appelle `resourceshare`. Pour personnaliser l’utilisateur et le mot de passe de connexion, copiez `.env.example` dans `.env` à la racine et modifiez `RESOURCESHARE_DB_USER` et `RESOURCESHARE_DB_PASSWORD` avant le premier démarrage. Si le volume MySQL existe déjà, modifiez également le compte dans MySQL pour conserver les données du volume.

Pour arrêter l’application, lancez `docker compose down`. Les données restent dans le volume MySQL. Si le port 8080 est occupé, ajoutez `RESOURCESHARE_PORT=8082` dans un fichier `.env` à la racine avant de relancer, puis ouvrez le port 8082.

Cette configuration sert la version web de démonstration sur votre machine. Pour lancer l’application native dans Expo Go, suivez la procédure locale.

## Démarrage sans Docker

Le projet nécessite npm, MySQL 8.0 ou 8.4 et une version compatible de Node.js (22 à partir de 22.13, 24 à partir de 24.3, ou 26 et versions ultérieures). Pour l’application mobile, utilisez Expo Go compatible avec le SDK 58 ou un client de développement Expo compilé avec le SDK 58.

Installez les dépendances depuis la racine du dépôt. Si le téléchargement est interrompu par `ECONNRESET`, relancez avec `npm ci --prefer-offline`.

```sh
npm ci
```

Une fois l’installation terminée, créez les fichiers d’environnement manquants.

```sh
test -e server/.env || cp server/.env.example server/.env
test -e mobile/.env || cp mobile/.env.example mobile/.env
```

Pour un serveur MySQL local sous Linux ou macOS, renseignez `DB_SOCKET` dans `server/.env`. Sous Ubuntu, le chemin par défaut est `/var/run/mysqld/mysqld.sock`. Vous pouvez vérifier le chemin dans MySQL avec `SHOW VARIABLES LIKE 'socket';`.

Créez la base et le compte de développement avec un administrateur MySQL. Remplacez `change-this-local-password` par le même mot de passe dans la commande SQL et dans `DB_PASSWORD`. Si le compte existe déjà, utilisez son mot de passe dans `server/.env`.

```sql
CREATE DATABASE IF NOT EXISTS resourceshare CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER IF NOT EXISTS 'resourceshare'@'localhost' IDENTIFIED BY 'change-this-local-password';
GRANT ALL PRIVILEGES ON resourceshare.* TO 'resourceshare'@'localhost';
```

Si `DB_SOCKET` pointe vers la base de développement configurée via `.mysql/my.cnf`, la commande `db:setup` démarre cette instance lorsque son socket est absent.

```sh
npm run db:setup && npm run db:seed && npm run api
```

Lancez Expo dans un second terminal.

```sh
npm run mobile
```

- Sur un téléphone physique, indiquez `EXPO_PUBLIC_API_URL=http://<IP-du-poste>:4000` dans `mobile/.env`, puis ouvrez le QR code depuis le même réseau local.
- Pour un émulateur Android, utilisez `http://10.0.2.2:4000`. Pour un simulateur iOS, utilisez `http://localhost:4000`.
- Pour l’aperçu navigateur, déclarez `WEB_ORIGIN=http://localhost:8081` dans `server/.env`, redémarrez l’API et lancez `npm run mobile -- --web --localhost --port 8081`. Ouvrez [l’aperçu Expo isolé](http://localhost:8081/index.html) pour que le navigateur autorise SQLite WebAssembly. L’aperçu conserve la session uniquement pendant la navigation dans l’application. Sur Android et iOS, la session est conservée dans SecureStore.
- L’API doit être accessible depuis l’appareil. Une installation hébergée doit utiliser une URL HTTPS.

Le catalogue est alimenté par MySQL. Pour créer un administrateur sans les données de démonstration, configurez `ADMIN_EMAIL` et `ADMIN_PASSWORD` dans `server/.env` avant `npm run db:setup`. Le mot de passe doit contenir au moins 12 caractères. Utilisez le jeu de démonstration dans une base de développement dédiée.

## Démonstration

Les comptes ci-dessous partagent le mot de passe `DemoResource!2026`. Les locations à venir sont datées relativement au premier chargement du jeu de données.

| Compte | Adresse | Activité préchargée |
| --- | --- | --- |
| BuildPro | `buildpro@demo.resourceshare.test` | Ressources BTP et demande de location reçue |
| RenovPlus | `renovplus@demo.resourceshare.test` | Bétonnière en favori, demande envoyée et location clôturée |
| EventPro | `eventpro@demo.resourceshare.test` | Salle de réunion et besoin de cinq vidéoprojecteurs |
| TechPro | `techpro@demo.resourceshare.test` | Vidéoprojecteurs et offre en attente |
| Atlas Mobilité | `atlas@demo.resourceshare.test` | Fourgon utilitaire |
| AgroAtlas | `agroatlas@demo.resourceshare.test` | Tracteur, irrigation et motoculteurs |
| Maghreb Logistique | `maghreblog@demo.resourceshare.test` | Chariot élévateur et transpalettes |
| AtelierPro | `atelierpro@demo.resourceshare.test` | Machines industrielles et air comprimé |
| CleanPro | `cleanpro@demo.resourceshare.test` | Matériel de nettoyage, location en cours et incident |
| GastroPro | `gastropro@demo.resourceshare.test` | Cuisine, buffet et conservation |
| OfficePro | `officepro@demo.resourceshare.test` | Bureautique, espaces et salle de formation |
| MediEquip | `mediequip@demo.resourceshare.test` | Mobilier et matériel professionnel de santé |
| SportPro | `sportpro@demo.resourceshare.test` | Matériel de fitness |
| LabPro | `labpro@demo.resourceshare.test` | Équipement de laboratoire |
| Administration | `admin@demo.resourceshare.test` | Supervision et modération |

1. Connectez-vous à BuildPro puis ouvrez **Activité → Locations** pour accepter la demande concernant la bétonnière.
2. À partir du premier jour de location, BuildPro et RenovPlus confirment chacun la remise, puis la restitution. Après la clôture, les deux partenaires peuvent laisser un avis.
3. Connectez-vous à EventPro et ouvrez **Activité → Offres → Reçues**. Acceptez l’offre de TechPro pour créer une demande au prix proposé. TechPro confirme ensuite la disponibilité.
4. Signalez une annonce depuis sa fiche avec un compte entreprise. Dans l’espace d’administration, ouvrez **Signalements**, examinez l’annonce, puis consignez votre décision.
5. Consultez une fiche et attendez le téléchargement des données. Coupez l’accès à l’API et rouvrez l’application. La fiche et les résultats déjà téléchargés restent consultables. Vérifiez l’indication hors ligne et reconnectez-vous pour actualiser les données.

Le jeu initial enrichi comprend 25 catégories, 51 annonces illustrées et 14 entreprises fictives dans six villes. Il contient aussi des locations aux différentes étapes, des messages, des documents PDF, des cautions, des états des lieux, des incidents et des interventions de maintenance. Les photos réelles de 19 annonces proviennent de Wikimedia Commons et de Flickr ; leurs auteurs et licences sont détaillés dans `server/demo/credits.html`. Les autres illustrations sont générées. Elles ne constituent pas des photos contractuelles des annonces fictives. Le catalogue enrichi est installé une seule fois sur les bases de démonstration existantes.

## Architecture

- `mobile/src/` contient l’interface React Native en français, les composants React Native Paper Material 3 et le client REST. SQLite conserve les annonces publiques, les favoris associés au compte, les recherches, les consultations récentes et l’apparence. Les prix et les disponibilités sont indicatifs hors ligne. Au retour du réseau, les annonces enregistrées sont mises à jour et les annonces devenues privées sont retirées du cache.
- `server/` contient l’API Express, ses contrôles d’accès et ses requêtes MySQL paramétrées. Les mots de passe sont protégés par scrypt. Les jetons de session expirent après sept jours et seul leur condensat est stocké côté serveur. MySQL conserve aussi les images importées et réencodées par l’API.
- `server/schema.sql` définit les tables, les relations et les catégories initiales. Les retraits d’annonces préservent l’historique. Les décisions de modération sont journalisées avec leur motif.
- La date de début est incluse et celle de fin exclue. Une période de location dure de 1 à 365 jours. Les prix sont stockés en centimes de MAD. Chaque demande conserve son tarif et son montant convenus. La confirmation verrouille la ressource et vérifie le pic d’occupation sur la période avant de réserver le stock. Une offre acceptée crée une seule réservation, dans la même transaction que son acceptation.

## Vérifications

```sh
npm run typecheck
npm test
```

Pour lancer les tests HTTP, créez une base MySQL dédiée dont le nom se termine par `_test` et accordez l’accès à l’utilisateur configuré dans `server/.env`. Le scénario ajoute des données de test identifiées par un suffixe aléatoire.

```sh
DB_NAME=resourceshare_test npm run db:setup
DB_NAME=resourceshare_test npm run test:integration
```

Le scénario couvre l’authentification, les rôles, la publication avec photo, les filtres, les favoris, la concurrence sur le stock, les notifications, les étapes de location, les avis, l’acceptation simultanée d’une offre et la modération. Les tests unitaires vérifient le calcul d’occupation et les transitions de remise et de restitution.
