const DASHBOARD_FILE_ID = '1KCDdbXCpw9ZfTkGdFixOU65N_5VRoO4M';

function doGet() {
  const fichier = DriveApp.getFileById(DASHBOARD_FILE_ID);
  if (fichier.getMimeType() !== 'text/html') {
    throw new Error('Le fichier de restitution doit être au format HTML.');
  }
  return HtmlService.createHtmlOutput(fichier.getBlob().getDataAsString('UTF-8'))
    .setTitle('Pilotage commercial · PINV / PEX')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
