# Dashboard HTML de Pilotage Commercial

L’application web Apps Script affiche le fichier HTML v4 depuis le Drive privé. Le fichier contient les données de la v3 et s’actualise lorsque le contenu de ce fichier Drive est remplacé. Le dépôt versionne le code de l’application. Le projet web est distinct du script d’import lié au classeur.

## Premier déploiement

Depuis ce dossier, avec le compte Google propriétaire du fichier HTML et l’API Apps Script activée dans [les paramètres utilisateur](https://script.google.com/home/usersettings) :

1. Exécuter `clasp login`.
2. Créer le projet avec `clasp create --type webapp --title "Pilotage Commercial — Dashboard HTML"`.
3. Exécuter `clasp push`, puis `clasp deploy --description "Dashboard HTML v4"`.
4. Ouvrir l’URL en `/exec` générée pour ce déploiement. L’accès est limité au compte qui déploie.

Si le projet web existe déjà, renseigner son identifiant de script dans le fichier local `.clasp.json` avant la synchronisation. Pour une nouvelle version, mettre à jour le déploiement existant avec `clasp deploy --deploymentId ID --description "Nouvelle version"` afin de conserver le même lien.

## Objectifs modifiables dans Google Sheets

La version déployée de `Code.gs` lit l’onglet **⚙️ Config objectifs** à chaque ouverture. Dans les colonnes B à M, les lignes 4 et 5 portent les objectifs Tous comptes (ventes brutes et actes) et les lignes 11 et 12 les objectifs Comptes AC. Le propriétaire du déploiement doit autoriser la lecture de Sheets lors de la mise à jour Apps Script. Le HTML autonome contient les objectifs enregistrés lors de sa préparation.
