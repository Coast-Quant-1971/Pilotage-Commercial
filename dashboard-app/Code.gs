const DASHBOARD_FILE_ID = '1KCDdbXCpw9ZfTkGdFixOU65N_5VRoO4M';
const OBJECTIFS_KEY = 'objectifs_2026';

function doGet() {
  const fichier = DriveApp.getFileById(DASHBOARD_FILE_ID);
  if (fichier.getMimeType() !== 'text/html') {
    throw new Error('Le fichier de restitution doit être au format HTML.');
  }
  const lot = lireLotDynamics_();
  const horodatage = lot?.horodatage ?? '';
  const html = appliquerLotDynamics_(fichier.getBlob().getDataAsString('UTF-8'), lot)
    .replace('data-lot-publie=""', () => 'data-lot-publie="' + horodatage + '"');
  const bloc = /(<script type="application\/json" id="objective-config">)null(<\/script>)/;
  const config = { ...lireObjectifsEnregistres_(), accountEditor: true };
  const restitution = html.replace(bloc, (_, ouverture, fermeture) =>
    ouverture + JSON.stringify(config).replace(/</g, '\\u003c') + fermeture);
  return HtmlService.createHtmlOutput(restitution)
    .setTitle('Pilotage commercial · PINV / PEX')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function lireHorodatageExportDashboard() {
  return lireLotDynamics_()?.horodatage ?? '';
}

function lireObjectifsEnregistres_() {
  const valeur = PropertiesService.getScriptProperties().getProperty(OBJECTIFS_KEY);
  return valeur ? JSON.parse(valeur) : { revision: 0 };
}

function enregistrerObjectifs(objectifs, revision) {
  return sauvegarderConfiguration_(revision, actuel => {
    const comptes = ['all', 'AC', ...(actuel.accountConfig?.accounts ?? []).map(compte => compte.id)];
    const goals = {};
    for (const id of comptes) {
      const bloc = objectifs && objectifs[id];
      if (!Array.isArray(bloc) || bloc.length !== 2 || !bloc.every(ligne =>
        Array.isArray(ligne) && ligne.length === 12 && ligne.every(valeur =>
          (valeur === null && id !== 'all' && id !== 'AC') ||
          (Number.isInteger(valeur) && valeur >= 0 && valeur <= 999999)))) {
        throw new Error('Renseignez un nombre entier positif ou nul pour chaque objectif obligatoire.');
      }
      goals[id] = bloc;
    }
    return { ...actuel, goals };
  });
}

function enregistrerComptes(config, revision) {
  return sauvegarderConfiguration_(revision, actuel => {
    if (!config || !Array.isArray(config.accounts) || config.accounts.length > 10 ||
        !config.assignments || typeof config.assignments !== 'object' || Array.isArray(config.assignments)) {
      throw new Error('Configuration des comptes invalide ou limite de dix comptes supplémentaires atteinte.');
    }
    const ids = new Set(['all', 'AC']);
    const noms = new Set(['tous comptes', 'comptes ac', 'ac']);
    const accounts = config.accounts.map(compte => {
      const nom = typeof compte?.name === 'string' ? compte.name.trim() : '';
      const id = compte?.id;
      if (typeof id !== 'string' || !/^compte-[0-9a-f-]{36}$/.test(id) || ids.has(id) ||
          !nom || nom.length > 60 || noms.has(nom.toLowerCase())) {
        throw new Error('Choisissez un nom de compte unique.');
      }
      ids.add(id);
      noms.add(nom.toLowerCase());
      return { id, name: nom };
    });
    const liens = Object.entries(config.assignments);
    if (liens.length > 200 || !liens.every(([id, compte]) => /^[0-9a-f]{20}$/.test(id) && ids.has(compte))) {
      throw new Error('Un rattachement de conseiller est invalide.');
    }
    return { ...actuel, accountConfig: { accounts, assignments: Object.fromEntries(liens) } };
  });
}

function sauvegarderConfiguration_(revision, appliquer) {
  const utilisateur = Session.getActiveUser().getEmail();
  if (!utilisateur || utilisateur !== Session.getEffectiveUser().getEmail()) {
    throw new Error('L’enregistrement est réservé au compte qui exécute ce déploiement privé.');
  }
  const verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    const actuel = lireObjectifsEnregistres_();
    if (revision !== actuel.revision) {
      throw new Error('La configuration a changé dans une autre fenêtre. Rechargez le dashboard.');
    }
    const resultat = { ...appliquer(actuel), revision: actuel.revision + 1 };
    const valeur = JSON.stringify(resultat);
    if (Utilities.newBlob(valeur).getBytes().length > 8500) {
      throw new Error('La configuration dépasse la capacité de stockage.');
    }
    PropertiesService.getScriptProperties().setProperty(OBJECTIFS_KEY, valeur);
    return resultat;
  } finally {
    verrou.releaseLock();
  }
}
