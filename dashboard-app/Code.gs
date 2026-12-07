const DASHBOARD_FILE_ID = '1KCDdbXCpw9ZfTkGdFixOU65N_5VRoO4M';
const OBJECTIFS_KEY = 'objectifs_2026';

function doGet() {
  const fichier = DriveApp.getFileById(DASHBOARD_FILE_ID);
  if (fichier.getMimeType() !== 'text/html') {
    throw new Error('Le fichier de restitution doit être au format HTML.');
  }
  const html = fichier.getBlob().getDataAsString('UTF-8');
  const bloc = /(<script type="application\/json" id="objective-config">)null(<\/script>)/;
  const config = lireObjectifsEnregistres_();
  const restitution = html.replace(bloc, (_, ouverture, fermeture) =>
    ouverture + JSON.stringify(config) + fermeture);
  return HtmlService.createHtmlOutput(restitution)
    .setTitle('Pilotage commercial · PINV / PEX')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function lireObjectifsEnregistres_() {
  const valeur = PropertiesService.getScriptProperties().getProperty(OBJECTIFS_KEY);
  return valeur ? JSON.parse(valeur) : { revision: 0 };
}

function enregistrerObjectifs(objectifs, revision) {
  const utilisateur = Session.getActiveUser().getEmail();
  if (!utilisateur || utilisateur !== Session.getEffectiveUser().getEmail()) {
    throw new Error('L’enregistrement est réservé au compte qui exécute ce déploiement privé.');
  }
  const lignes = ['all', 'AC'].map(compte => objectifs && objectifs[compte]);
  if (!lignes.every(bloc => Array.isArray(bloc) && bloc.length === 2 &&
      bloc.every(ligne => Array.isArray(ligne) && ligne.length === 12 &&
        ligne.every(valeur => Number.isInteger(valeur) && valeur >= 0 && valeur <= 999999)))) {
    throw new Error('Renseignez un nombre entier positif ou nul pour chaque mois.');
  }
  const verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    const actuel = lireObjectifsEnregistres_();
    if (revision !== actuel.revision) {
      throw new Error('Les objectifs ont changé dans une autre fenêtre. Rechargez le dashboard.');
    }
    const resultat = { goals: { all: lignes[0], AC: lignes[1] }, revision: actuel.revision + 1 };
    PropertiesService.getScriptProperties().setProperty(OBJECTIFS_KEY, JSON.stringify(resultat));
    return resultat;
  } finally {
    verrou.releaseLock();
  }
}
