# Dashboard HTML de Pilotage Commercial

L’application web Apps Script affiche le fichier HTML v4 depuis le Drive privé. Le fichier contient les données de la v3 et s’actualise lorsque le contenu de ce fichier Drive est remplacé. Le dépôt versionne le code de l’application. Le projet web est distinct du script d’import lié au classeur.

## Premier déploiement

Depuis ce dossier, avec le compte Google propriétaire du fichier HTML et l’API Apps Script activée dans [les paramètres utilisateur](https://script.google.com/home/usersettings) :

1. Exécuter `clasp login`.
2. Créer le projet avec `clasp create --type webapp --title "Pilotage Commercial — Dashboard HTML"`.
3. Exécuter `clasp push`, puis `clasp deploy --description "Dashboard HTML v4"`.
4. Ouvrir l’URL en `/exec` générée pour ce déploiement. L’accès est limité au compte qui déploie.

Si le projet web existe déjà, renseigner son identifiant de script dans le fichier local `.clasp.json` avant la synchronisation. Pour une nouvelle version, mettre à jour le déploiement existant avec `clasp deploy --deploymentId ID --description "Nouvelle version"` afin de conserver le même lien.

## Modifier les objectifs dans le dashboard

Dans **Objectifs de ventes**, le bouton **Modifier les objectifs** ouvre les quatre séries mensuelles. Le HTML fournit les valeurs initiales. L’application privée sauvegarde ensuite les valeurs dans les propriétés du projet Apps Script. Le réalisé reste celui du dernier export Dynamics intégré.

Pour activer l’enregistrement sur le lien existant, mettez à jour `Code.gs` et le manifeste dans le projet qui sert ce lien. Dans **Gérer les déploiements**, modifiez le déploiement existant et sélectionnez une nouvelle version. Conservez **Exécuter en tant que moi** et **Moi uniquement**, puis autorisez l’accès demandé.

La vue **Configuration** permet aussi de créer des comptes et d'affecter les conseillers. **Tous comptes** reste le total global. Les conseillers sont identifiés par la clé dérivée de leur nom dans les exports actuels. Sans affectation explicite, le filtre AC conserve les sélections historiques distinctes pour les ventes et les actes. La table de référence Excel reste une photographie indépendante des rattachements modifiés.

## Imports Dynamics automatiques

Le projet lit le dossier Drive synchronisé [Exports Dynamics](https://drive.google.com/drive/folders/1bYcA-B1YRUpyZmubi274XL3uiEdfPEMn) et alimente la copie de migration. La tâche Windows continue de produire les quatre fichiers. Apps Script vérifie toutes les cinq minutes si les quatre exports d’un passage sont disponibles. Chaque passage est identifié par la date et l’heure du nom de fichier. Un passage incomplet laisse le lot précédent en place.

### Activation dans le projet qui sert le dashboard

1. Mettez à jour le projet avec `Code.gs`, `Imports.gs` et `appsscript.json` de ce dossier. Dans l’éditeur Apps Script, le module à ajouter s’appelle **Imports**. Affichez le manifeste depuis **Paramètres du projet** si nécessaire. Pour un projet Google Cloud standard, activez également les API Google Drive et Google Sheets dans ce projet Cloud.
2. Sélectionnez **controlerImportDynamics** et cliquez sur **Exécuter**. Autorisez les accès demandés avec le compte qui possède le déploiement. Dans le **Journal d'exécution**, vérifiez le créneau et les volumes des quatre fichiers. Le contrôle ne remplace aucune donnée.
3. Exécutez **installerImportsDynamics**. Dans **Déclencheurs**, vérifiez qu’une seule ligne appelle **importerDynamicsPlanifie** toutes les cinq minutes. Pour lancer le premier import immédiatement, exécutez **importerDynamicsPlanifie** une fois.
4. Via **Déployer → Gérer les déploiements**, modifiez le déploiement existant et sélectionnez **Nouvelle version**. Le lien `/exec` existant reste utilisable. Gardez les paramètres d’accès existants. Rechargez la page et comparez la date du lot avec celle de l’onglet **Accueil**.

L’import cible les exports 2026 et la structure actuelle du classeur. Avant d’ouvrir l’exercice 2027, adaptez le millésime et les vues annuelles ensemble. Une exécution en échec laisse le dernier lot publié disponible et les détails de l’erreur se trouvent dans **Exécutions**. Le bouton **Actualiser** du dashboard est prévu pour une évolution ultérieure.

### Décompte RDV par contact

La version avec déduplication lit la colonne **Contact** de l’export RDV et ajoute une clé dérivée du nom au lot publié. Le nom du client n’est pas ajouté au dashboard. Les lignes sans contact gardent leur comptage individuel. Après la mise à jour du fichier `Imports.gs` dans Apps Script, la règle s’applique à partir du prochain lot publié. Pour les doublons dans une même sélection, le dashboard privilégie une opportunité retenue, puis la plus avancée dans le parcours.

### Provenance des rendez-vous

Le quatrième fichier est **Dashboard - Tous les rendez-vous**. Il enrichit **CDV & RDV** par contact, vendeur, étape et date et heure exactes. Seules les correspondances uniques et sans provenance contradictoire alimentent le filtre. Le fichier complémentaire ne crée aucune opportunité supplémentaire dans le tableau de bord. Le journal indique le nombre de provenances rapprochées.

Dans un projet déjà installé, remplacez seulement le contenu de `Imports.gs`. Le déclencheur existant exécutera la nouvelle version du code enregistré. Exécutez `importerDynamicsPlanifie` pour publier immédiatement. Le dernier créneau peut être repris une fois si sa publication précédente provenait de trois fichiers.

## Lancer les exports depuis le dashboard

1. Sur le PC Windows qui exécute **Exports Dynamics Pichet**, lancez `Installer-Relais-Dynamics.ps1` avec votre compte habituel. Le script enregistre le lien Windows utilisé par le bouton et vérifie que la tâche existe.
2. Dans Apps Script, mettez à jour `Code.gs`, puis publiez une nouvelle version du déploiement web existant avec les réglages d’accès actuels.
3. Dans le dashboard, cliquez sur **Lancer les exports**, autorisez l’ouverture du relais dans le navigateur et confirmez dans Windows. Le déclencheur Apps Script existant importe les quatre fichiers après leur synchronisation. Lorsque le lot est publié, le tableau de bord propose **Afficher les données à jour**.

Le PC doit être allumé et le déclencheur Apps Script actif. L’horodatage suivi correspond au nouveau lot publié.
