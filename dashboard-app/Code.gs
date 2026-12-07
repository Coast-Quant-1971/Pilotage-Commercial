const DASHBOARD_FILE_ID = '1KCDdbXCpw9ZfTkGdFixOU65N_5VRoO4M';
const PILOTAGE_SHEET_ID = '1_-fovr9B3VDSF1M_JfkyZOO-pBQNpKTd3WppKqLkRug';

function doGet() {
  const fichier = DriveApp.getFileById(DASHBOARD_FILE_ID);
  if (fichier.getMimeType() !== 'text/html') {
    throw new Error('Le fichier de restitution doit être au format HTML.');
  }
  const html = fichier.getBlob().getDataAsString('UTF-8');
  const bloc = /(<script type="application\/json" id="objective-goals">)[\s\S]*?(<\/script>)/;
  const restitution = html.replace(bloc, (_, ouverture, fermeture) =>
    ouverture + JSON.stringify(lireObjectifs_()) + fermeture);
  return HtmlService.createHtmlOutput(restitution)
    .setTitle('Pilotage commercial · PINV / PEX')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function lireObjectifs_() {
  const feuille = SpreadsheetApp.openById(PILOTAGE_SHEET_ID).getSheetByName('⚙️ Config objectifs');
  if (!feuille) throw new Error('Onglet Config objectifs introuvable.');
  const lignes = feuille.getRange('B4:M12').getValues();
  const ligne = index => lignes[index].map(valeur => Number.isFinite(valeur) ? valeur : null);
  return { all: [ligne(0), ligne(1)], AC: [ligne(7), ligne(8)] };
}
