const DOSSIER_IMPORTS = '1bYcA-B1YRUpyZmubi274XL3uiEdfPEMn';
const CLASSEUR_IMPORTS = '1_-fovr9B3VDSF1M_JfkyZOO-pBQNpKTd3WppKqLkRug';
const MIME_EXPORT_DYNAMICS = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const PREPARATION_DYNAMICS = '_Préparation Dynamics';
const PUBLICATION_DYNAMICS = '_Lot Dynamics publié';
const HEURES_DYNAMICS = [8, 10, 12, 14, 16, 18, 20];
const VUES_DYNAMICS = ['brutes', 'actees', 'rdv'];
const EXPORTS_DYNAMICS = [...VUES_DYNAMICS, 'rendezvous'];

function installerImportsDynamics() {
  controlerImportDynamics();
  const existants = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'importerDynamicsPlanifie');
  if (!existants.length) ScriptApp.newTrigger('importerDynamicsPlanifie').timeBased().everyMinutes(5).create();
  existants.slice(1).forEach(t => ScriptApp.deleteTrigger(t));
}

function controlerImportDynamics() {
  return traiterLotDynamics_(false);
}

function importerDynamicsPlanifie() {
  return traiterLotDynamics_(true);
}

function dateExportDynamics_(texte) {
  const match = texte.match(/ (\d{2})-(\d{2})-(\d{4}) (\d{2})-(\d{2})-(\d{2})\.xlsx$/i);
  if (!match) return null;
  const [, jour, mois, annee, h, m, s] = match;
  const heures = Number(h);
  const creneau = [...HEURES_DYNAMICS].reverse().find(heure => heures >= heure);
  if (creneau === undefined || heures >= creneau + 2) return null;
  const date = annee + '-' + mois + '-' + jour;
  return {date, heure: h + 'h' + m, cle: date + 'T' + String(creneau).padStart(2, '0'),
    stamp: date + 'T' + h + ':' + m + ':' + s, secondes: heures * 3600 + Number(m) * 60 + Number(s)};
}

function choisirLotDynamics_(fichiers, apres, dernierHorodatage = null) {
  const groupes = new Map();
  for (const fichier of fichiers) {
    const nom = fichier.name;
    const type = /^Ventes Brutes\b/i.test(nom) ? 'brutes'
      : /^Ventes Actées\b/i.test(nom) ? 'actees' : /^CDV\s*&\s*RDV\b/i.test(nom) ? 'rdv'
      : /^Dashboard\s*-\s*Tous les rendez-vous\b/i.test(nom) ? 'rendezvous' : null;
    const date = dateExportDynamics_(nom);
    if (!type || !date || !date.date.startsWith('2026-') || date.cle < apres) continue;
    if (!groupes.has(date.cle)) groupes.set(date.cle, Object.fromEntries(EXPORTS_DYNAMICS.map(type=>[type,[]])));
    groupes.get(date.cle)[type].push({...date, fichier});
  }
  for (const cle of [...groupes.keys()].sort().reverse()) {
    const groupe = groupes.get(cle);
    // Un lot contient quatre exports consécutifs de types distincts, quel que soit leur ordre.
    const suite = EXPORTS_DYNAMICS.flatMap(type => groupe[type].map(item => ({...item,type})))
      .sort((a,b) => a.stamp.localeCompare(b.stamp));
    for (let i=suite.length-EXPORTS_DYNAMICS.length;i>=0;i--) {
      const lot=suite.slice(i,i+EXPORTS_DYNAMICS.length);
      const horodatage = lot.at(-1).stamp;
      if (new Set(lot.map(item=>item.type)).size===EXPORTS_DYNAMICS.length &&
          lot.at(-1).secondes-lot[0].secondes<=15*60 &&
          (cle !== apres || !dernierHorodatage || lot[0].stamp > dernierHorodatage)) {
        return {cle, horodatage, date:lot[0].date, fichiers:Object.fromEntries(lot.map(item=>[item.type,item]))};
      }
    }
  }
  return null;
}

function traiterLotDynamics_(publier) {
  const verrou=LockService.getScriptLock();
  if (!verrou.tryLock(1000)) return {etat:'En cours'};
  try {
    const actuel=lireLotDynamics_();
    const classeur=SpreadsheetApp.openById(CLASSEUR_IMPORTS);
    const fiche=classeur.getSheetByName('Accueil').getRange('C13').getDisplayValue();
    const deja = actuel?.cle ?? '2026-12-09T20';
    const fs=DriveApp.getFolderById(DOSSIER_IMPORTS).getFilesByType(MIME_EXPORT_DYNAMICS);
    const fichiers=[];
    while (fs.hasNext()) {
      const f=fs.next();
      fichiers.push({id:f.getId(),name:f.getName()});
    }
    const lot=choisirLotDynamics_(fichiers,deja,actuel?.lieuR0SourceInclus ? actuel.horodatage : null);
    if (!lot) {
      console.log('Aucun nouveau lot Dynamics complet. Dernier publié : '+(actuel?.horodatage ?? deja));
      return {etat:'Aucun nouveau lot complet', dernier:actuel?.cle ?? fiche};
    }
    const tables=Object.fromEntries(EXPORTS_DYNAMICS.map(type=>[type,lireExportDynamics_(lot.fichiers[type].fichier,type,lot.date)]));
    const enrichies = enrichirProvenancesDynamics_(tables.rdv,tables.rendezvous);
    const html=lireHtmlDynamics_();
    const lotWeb=construireLotWebDynamics_(html,lot,tables);
    verifierOngletsDynamics_(classeur, destinationsDynamics_(tables));
    const volumes=Object.fromEntries(EXPORTS_DYNAMICS.map(type=>[type,tables[type].length]));
    const resultat={etat:publier?'Publié':'Contrôlé',lot:lot.cle,horodatage:lot.horodatage,volumes,provenancesRapprochees:enrichies};
    if (publier) publierLotDynamics_(classeur,{...lotWeb,horodatage:lot.horodatage,volumes,lieuxRdvInclus:true,ventesRattacheesIncluses:true,lieuR0SourceInclus:true},tables);
    console.log(JSON.stringify(resultat));
    return resultat;
  } finally { verrou.releaseLock(); }
}

function lireHtmlDynamics_() {
  return DriveApp.getFileById(DASHBOARD_FILE_ID).getBlob().getDataAsString('UTF-8');
}

function lireExportDynamics_(fichier,type,dateLot) {
  const excel=DriveApp.getFileById(fichier.id);
  const temp=Drive.Files.create({name:'Contrôle export Dynamics',mimeType:'application/vnd.google-apps.spreadsheet'},excel.getBlob(),{fields:'id'});
  try {
    const doc=Sheets.Spreadsheets.get(temp.id,{fields:'sheets(properties(title,hidden))'});
    const feuille=doc.sheets.find(s=>!s.properties.hidden).properties.title;
    const range="'"+feuille.replace(/'/g,"''")+"'";
    const lignes=Sheets.Spreadsheets.Values.get(temp.id,range,{valueRenderOption:'UNFORMATTED_VALUE',dateTimeRenderOption:'SERIAL_NUMBER'}).values ?? [];
    const entetes=lignes[0] ?? [];
    const champ = (nom, facultatif=false) => {
      const index=entetes.indexOf(nom);
      if ((!facultatif && index<0) || (index>=0 && index!==entetes.lastIndexOf(nom))) {
        throw new Error('En-tête absent ou ambigu pour '+type+' : '+nom);
      }
      return index;
    };
    if (type === 'rendezvous') {
      const champs = ['(Ne pas modifier) Rendez-vous','Contact','Vendeur','Type RDV','Heure de début',
        'Provenance (Cycle de vente) (Cycle de vente)','Lieu du RDV'].map(nom=>champ(nom));
      const rendezvous = lignes.slice(1).filter(row=>row[champs[0]]).map(row=>champs.map(index=>row[index]));
      if (!rendezvous.length || new Set(rendezvous.map(row=>row[0])).size !== rendezvous.length) {
        throw new Error('Export Tous les rendez-vous vide ou identifiants dupliqués.');
      }
      return rendezvous;
    }
    const reseau='Type de réseau (Agence vendeur) (Agence)';
    const dateFin=Date.parse(dateLot+'T00:00:00Z')/86400000+25569;
    const debut=Date.UTC(Number(dateLot.slice(0,4)),0,1)/86400000+25569;
    const dateValide=value=>Number.isFinite(value)&&Math.floor(value)>=debut&&Math.floor(value)<=dateFin;
    const id=champ(type==='rdv'?'(Ne pas modifier) Opportunité':'(Ne pas modifier) Offre du cycles de vente');
    const ids=new Set();
    const brutes=type==='brutes';
    const ventes=[reseau,'Agence vendeur','Vendeur','Programme','Composition','Nom (Type) (Type de lot)',
      brutes?'Date de validation de la réservation':'Date du statut','Date de signature',null,brutes?'Prix Immo':'Prix de vente',
      'Montant de la remise','Statut de financement',"Statut résa à l'acte"];
    const rdv=[reseau,'Agence vendeur','Vendeur','Étape du cycle de vente','Date du R0','Date du R1','Date du R2',
      'Motif de clôture du R0','Motif de clôture du R1','Motif de clôture du R2','Provenance'];
    const noms=type==='rdv'?rdv:ventes;
    const indices=noms.map(nom=>nom===null?-1:champ(nom,nom==='Provenance'));
    const statut=type==='rdv'?-1:champ('Date du statut');
    const contact=champ('Contact',true);
    const lieuR0 = type==='rdv' ? champ('Lieu du R0',true) : -1;
    const données=[];
    for (const [i,row] of lignes.slice(1).entries()) {
      if (!row.some(value=>value!=='' && value!=null)) continue;
      if (!row[id] || ids.has(row[id])) throw new Error('Identifiant absent ou dupliqué : '+type+' ligne '+(i+2));
      ids.add(row[id]);
      const valeurs=indices.map(index=>index<0?null:(row[index] ?? null));
      if (type==='rdv') {
        if (!Number.isFinite(valeurs[4]) || [5,6].some(j=>valeurs[j]!==null && valeurs[j]!=='' && !Number.isFinite(valeurs[j]))) {
          throw new Error('Date RDV invalide, ligne '+(i+2));
        }
        valeurs.push(cleConseillerDynamics_(row[contact]),[],String(row[lieuR0] ?? '').trim());
      } else {
        if (!dateValide(valeurs[brutes?7:6]) || !Number.isFinite(valeurs[9]) ||
            [6,7].some(j=>valeurs[j]!==null && valeurs[j]!=='' && !Number.isFinite(valeurs[j]))) {
          throw new Error('Date ou prix invalide pour '+type+' ligne '+(i+2));
        }
        valeurs.push(Number.isFinite(row[statut])?row[statut]:null,cleConseillerDynamics_(row[contact]));
      }
      données.push(valeurs);
    }
    if (!données.length) throw new Error('Export vide : '+type);
    return données;
  } finally {
    try { Drive.Files.update({trashed:true},temp.id); }
    catch (error) { console.warn('Conversion temporaire non supprimée : '+error.message); }
  }
}

function cleRendezVousDynamics_(contact,vendeur,type,date) {
  if (!contact || !vendeur || !Number.isFinite(date) || !/^r[012]$/.test(type)) return '';
  const normaliser = valeur=>String(valeur).normalize('NFKC').trim().toLowerCase().replace(/\s+/gu,' ');
  // La conversion XLSX peut introduire une fraction de milliseconde.
  return JSON.stringify([contact,normaliser(vendeur),type,Math.round(date*86400)]);
}

function enrichirProvenancesDynamics_(opportunites,rendezvous) {
  const sources = new Map();
  for (const [,contact,vendeur,type,date,provenance,lieu] of rendezvous) {
    const etape = String(type ?? '').toLowerCase().replace(/\s+/gu,'');
    const cle = cleRendezVousDynamics_(cleConseillerDynamics_(contact),vendeur,etape,date);
    if (!cle) continue;
    sources.set(cle,sources.has(cle) ? null : {provenance:String(provenance ?? '').trim(),lieu:String(lieu ?? '').trim()});
  }
  const occurrences = new Map();
  const cles = opportunites.map(row=>[4,5,6].map((col,i)=>{
    const cle = cleRendezVousDynamics_(row[11],row[2],'r'+i,row[col]);
    if (cle) occurrences.set(cle,(occurrences.get(cle) ?? 0)+1);
    return cle;
  }));
  let enrichies = 0;
  for (const [i,row] of opportunites.entries()) {
    const correspondances = cles[i].filter(cle=>occurrences.get(cle)===1).map(cle=>sources.get(cle)).filter(Boolean);
    const valeurs = new Set(correspondances.map(source=>source.provenance).filter(Boolean));
    row[12] = [...new Set(correspondances.map(source=>source.lieu).filter(Boolean))];
    if (!row[13] && occurrences.get(cles[i][0])===1) row[13] = sources.get(cles[i][0])?.lieu ?? '';
    if (!row[10] && valeurs.size === 1) {
      row[10] = valeurs.values().next().value;
      enrichies++;
    }
  }
  return enrichies;
}

function cleConseillerDynamics_(nom) {
  const normal=String(nom ?? '').normalize('NFKC').trim().toLowerCase().replace(/\s+/gu,' ');
  if (!normal) return '';
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,normal,Utilities.Charset.UTF_8)
    .slice(0,10).map(byte=>(byte & 255).toString(16).padStart(2,'0')).join('');
}

function jsonDashboardDynamics_(html,id) {
  const match=html.match(new RegExp('<script type="application/json" id="'+id+'">([\\s\\S]*?)</script>'));
  if (!match) throw new Error('Bloc manquant dans le dashboard : '+id);
  return JSON.parse(match[1]);
}

function indexOpportunitesVentes_(opportunites) {
  const index = new Map();
  for (const row of opportunites) {
    if (!row[11] || !row[2] || !row[0]) continue;
    const cle = JSON.stringify([row[11],cleConseillerDynamics_(row[2]),row[0]]);
    if (!index.has(cle)) index.set(cle,[]);
    index.get(cle).push(row);
  }
  return index;
}

function rattacherVenteDynamics_(vente,index) {
  if (!vente[14] || !vente[2] || !vente[0] || !Number.isFinite(vente[7])) return null;
  const cle = JSON.stringify([vente[14],cleConseillerDynamics_(vente[2]),vente[0]]);
  const candidates = (index.get(cle) ?? []).filter(row=>Math.floor(row[4])<=Math.floor(vente[7]));
  if (candidates.length!==1) return null;
  const agence = candidates[0][1];
  return {agence, provenance:candidates[0][10] || '', lieu:candidates[0][13] || ''};
}

function construireLotWebDynamics_(html,lot,tables) {
  const roster=jsonDashboardDynamics_(html,'objective-roster');
  const objective={brutes:[],actees:[]}, suivi={brutes:[],actees:[]};
  const indexVentes = indexOpportunitesVentes_(tables.rdv);
  const ajouter=nom=>{
    const id=cleConseillerDynamics_(nom);
    if (id && !Object.hasOwn(roster,id)) roster[id]={name:String(nom).trim().replace(/\s+/gu,' '),AC:[]};
    return id;
  };
  for (const type of ['brutes','actees']) {
    const brutes=type==='brutes';
    for (const r of tables[type]) {
      const id=ajouter(r[2]);
      const ac=roster[id]?.AC.includes(type) ?? false;
      const date=r[brutes?7:6];
      const statut=String(r[11] ?? '').trim();
      const rattachement = rattacherVenteDynamics_(r,indexVentes);
      objective[type].push([date,r[0],ac,id,...(brutes?[statut,r[9]]:[r[7] || null]),rattachement]);
      if (!brutes || !['ACTE','VENTE ANNULEE'].includes(statut)) {
        suivi[type].push([r[0],r[3],r[5],date,statut||'Non renseigné',r[9],id,ac,brutes?r[13]:null,rattachement]);
      }
    }
  }
  const rdv=tables.rdv.map(r=>[r[0],r[1],ajouter(r[2]),r[3],...r.slice(4)]);
  const [,mois,jour]=lot.date.split('-');
  const dateFr=Number(jour)+' '+['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'][Number(mois)-1]+' '+lot.date.slice(0,4);
  return {cle:lot.cle, date:lot.date,dateFr, heures:Object.fromEntries(VUES_DYNAMICS.map(type=>[type,lot.fichiers[type].heure])),
    données:{'objective-roster':roster,'objective-data':objective,'veac-data':suivi,'rdv-source':rdv}};
}

function lireLotDynamics_() {
  const range="'"+PUBLICATION_DYNAMICS+"'!A:A";
  const meta=Sheets.Spreadsheets.get(CLASSEUR_IMPORTS,{fields:'sheets(properties(title))'});
  if (!meta.sheets.some(s=>s.properties.title===PUBLICATION_DYNAMICS)) return null;
  const values=Sheets.Spreadsheets.Values.get(CLASSEUR_IMPORTS,range).values;
  return values?.length ? JSON.parse(values.map(row=>row[0]).join('')) : null;
}

function destinationsDynamics_(tables) {
  return [['📋 Ventes Brutes',tables.brutes,1000,13,1],['✅ Ventes Actées',tables.actees,1000,13,1001],
    ['CDV & RDV',tables.rdv,4000,11,2001]];
}

function verifierOngletsDynamics_(classeur, dests) {
  for (const [nom,rows,max,columns] of dests) {
    const feuille = classeur.getSheetByName(nom);
    const largeurMin = nom === 'CDV & RDV' ? columns - 1 : columns;
    if (!feuille || feuille.getMaxRows() < max || feuille.getMaxColumns() < largeurMin || rows.length >= max) {
      throw new Error('Capacité ou onglet à vérifier : '+nom);
    }
  }
}

function publierLotDynamics_(classeur,lot,tables) {
  const dests = destinationsDynamics_(tables);
  const preparation=classeur.getSheetByName(PREPARATION_DYNAMICS) ?? classeur.insertSheet(PREPARATION_DYNAMICS);
  preparation.hideSheet();
  if (preparation.getMaxRows()<6000) preparation.insertRowsAfter(preparation.getMaxRows(),6000-preparation.getMaxRows());
  const publication=classeur.getSheetByName(PUBLICATION_DYNAMICS) ?? classeur.insertSheet(PUBLICATION_DYNAMICS);
  publication.hideSheet();
  SpreadsheetApp.flush();
  const convertir = (rows,n)=>rows.map(row=>row.slice(0,n).map(value=>value ?? ''));
  for (const [,rows,,columns,position] of dests) {
    Sheets.Spreadsheets.Values.update({values:convertir(rows,columns)},CLASSEUR_IMPORTS,
      "'"+PREPARATION_DYNAMICS+"'!A"+position,{valueInputOption:'RAW'});
  }
  const idPréparation=preparation.getSheetId();
  const requests=[];
  for (const [nom,rows,max,columns,position] of dests) {
    const feuille=classeur.getSheetByName(nom);
    const id=feuille.getSheetId();
    if (feuille.getMaxColumns()<columns) requests.push({appendDimension:{sheetId:id,dimension:'COLUMNS',length:columns-feuille.getMaxColumns()}});
    if (nom==='CDV & RDV') requests.push({updateCells:{start:{sheetId:id,rowIndex:0,columnIndex:10},
      rows:[{values:[{userEnteredValue:{stringValue:'Provenance'}}]}],fields:'userEnteredValue'}});
    requests.push({copyPaste:{source:{sheetId:idPréparation,startRowIndex:position-1,endRowIndex:position-1+rows.length,startColumnIndex:0,endColumnIndex:columns},
      destination:{sheetId:id,startRowIndex:1,endRowIndex:1+rows.length,startColumnIndex:0,endColumnIndex:columns},pasteType:'PASTE_VALUES'}});
    requests.push({updateCells:{range:{sheetId:id,startRowIndex:1+rows.length,endRowIndex:max,startColumnIndex:0,endColumnIndex:columns},fields:'userEnteredValue'}});
    const rdv = nom === 'CDV & RDV';
    const formats = rdv ? [4, 7] : [6, 8];
    requests.push({repeatCell:{
      range:{sheetId:id,startRowIndex:1,endRowIndex:1+rows.length,startColumnIndex:formats[0],endColumnIndex:formats[1]},
      cell:{userEnteredFormat:{numberFormat:{type:'DATE',pattern:'dd/mm/yyyy'}}},
      fields:'userEnteredFormat.numberFormat'
    }});
    if (rdv) requests.push({setBasicFilter:{filter:{range:{sheetId:id,startRowIndex:0,endRowIndex:1+rows.length,startColumnIndex:0,endColumnIndex:columns}}}});
  }
  const json=JSON.stringify(lot);
  const morceaux=[];
  for (let i=0;i<json.length;i+=30000) morceaux.push({values:[{userEnteredValue:{stringValue:json.slice(i,i+30000)}}]});
  requests.push({updateCells:{range:{sheetId:publication.getSheetId(),startRowIndex:0,endRowIndex:publication.getMaxRows(),startColumnIndex:0,endColumnIndex:1},
    rows:morceaux,fields:'userEnteredValue'}});
  const lignes=[
    'Dynamics · '+lot.dateFr,
    lot.volumes.brutes+' ventes brutes à '+lot.heures.brutes+' · '+lot.volumes.actees+' ventes actées à '+lot.heures.actees,
    'CDV & RDV à '+lot.heures.rdv+' · '+lot.volumes.rdv+' opportunités'
  ];
  requests.push({updateCells:{start:{sheetId:classeur.getSheetByName('Accueil').getSheetId(),rowIndex:12,columnIndex:2},
    rows:lignes.map(stringValue=>({values:[{userEnteredValue:{stringValue}}]})),fields:'userEnteredValue'}});
  Sheets.Spreadsheets.batchUpdate({requests},CLASSEUR_IMPORTS);
}

function appliquerLotDynamics_(html,lot) {
  if (!lot) return html;
  for (const [id,data] of Object.entries(lot.données)) {
    const pattern=new RegExp('(<script type="application/json" id="'+id+'">)[\\s\\S]*?(</script>)');
    html=html.replace(pattern,(_,debut,fin)=>debut+JSON.stringify(data).replace(/</g,'\\u003c')+fin);
  }
  const [annee,mois,jour]=lot.date.split('-').map(Number);
  const semaine=new Date(Date.UTC(annee,mois-1,jour));
  semaine.setUTCDate(semaine.getUTCDate()-((semaine.getUTCDay()+6)%7));
  return html.replace('Dynamics · 9 décembre 2026 · Brutes 14h00 / Actées 12h00','Dynamics · '+lot.dateFr+' · Brutes '+lot.heures.brutes+' / Actées '+lot.heures.actees)
    .replace('du 9 décembre 2026 à 17h09','du '+lot.dateFr+' à '+lot.heures.rdv)
    .replace(/9 décembre 2026/g,lot.dateFr)
    .replace('Date.UTC(2026, 11, 10)','Date.UTC('+annee+', '+(mois-1)+', '+(jour+1)+')')
    .replace(/2026-12-07/g,semaine.toISOString().slice(0,10)).replace(/2026-12-09/g,lot.date);
}
