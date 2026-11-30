// redaction.js : la synthèse du dossier et le courrier au néphrologue, SANS IA générative.
// Chaque phrase est construite à partir des valeurs du dossier : même dossier = même texte,
// et aucune valeur ne peut être inventée. Les pistes de prise en charge suivent KDIGO.
import { stadeG, stadeA, niveauKdigo, NIVEAUX_KDIGO, kfre, pourcent } from './clinique';
import { MODELE } from './modeleIA';

const date = d => new Date(d).toLocaleDateString('fr-FR');
const virgule = n => String(n).replace('.', ',');
const liste = mots => (mots.length < 2 ? mots.join('') : `${mots.slice(0, -1).join(', ')} et ${mots.at(-1)}`);

// Familles de médicaments reconnues dans les prescriptions (nom de la molécule)
const FAMILLES = {
  iec: ['ramipril', 'périndopril', 'perindopril', 'énalapril', 'enalapril', 'lisinopril', 'captopril'],
  ara2: ['losartan', 'valsartan', 'irbésartan', 'irbesartan', 'candésartan', 'candesartan', 'telmisartan', 'olmésartan', 'olmesartan'],
  isglt2: ['dapagliflozine', 'empagliflozine', 'canagliflozine'],
};
const trouver = (prescriptions, famille) =>
  prescriptions.find(p => FAMILLES[famille].some(m => p.medicament.toLowerCase().includes(m)));

// Tout ce qu'on sait du dossier, calculé une seule fois
function lireDossier(patient) {
  const { ia, faits } = patient.analyse;
  const bilans = [...patient.bilans].sort((a, b) => new Date(a.date_bilan) - new Date(b.date_bilan));
  const premier = bilans[0], dernier = bilans.at(-1);
  const g = faits.dfg != null ? stadeG(faits.dfg) : null;
  const a = faits.rac != null ? stadeA(faits.rac) : null;
  return {
    ia, faits, bilans, premier, dernier, g, a,
    niveau: g && a ? NIVEAUX_KDIGO[niveauKdigo(g, a)].toLowerCase() : null,
    risqueDialyse: faits.dfg != null ? kfre(patient.age, patient.sexe, faits.dfg, faits.rac) : null,
    types: patient.analyse.alertes.map(al => al.type),
    blocage: trouver(patient.prescriptions, 'iec') ?? trouver(patient.prescriptions, 'ara2'),
    isglt2: trouver(patient.prescriptions, 'isglt2'),
    ains: patient.prescriptions.find(p => p.est_ains),
  };
}

// ---------- Synthèse affichée dans la fiche ----------
export function syntheseDossier(patient) {
  const d = lireDossier(patient);
  const { faits, ia } = d;

  // 1. Ce que montrent les données
  const donnees = [];
  if (!d.dernier) {
    donnees.push('Aucun bilan rénal enregistré.');
  } else {
    donnees.push(d.bilans.length > 1
      ? `DFG : ${d.premier.dfg} le ${date(d.premier.date_bilan)}, puis ${d.dernier.dfg} le ${date(d.dernier.date_bilan)}`
        + (faits.penteDfg != null ? (faits.penteDfg > 0 ? `, soit une baisse de ${virgule(faits.penteDfg)} par an.` : ', stable ou en hausse.') : '.')
      : `DFG : ${d.dernier.dfg} le ${date(d.dernier.date_bilan)} (un seul bilan).`);
    donnees.push(d.bilans.length > 1
      ? `RAC : ${d.premier.rac} puis ${d.dernier.rac} mg/g.`
      : `RAC : ${d.dernier.rac} mg/g.`);
    donnees.push(`Stade KDIGO : ${d.g} ${d.a} (${d.niveau}).`);
    if (patient.diabete && d.dernier.hba1c != null) donnees.push(`HbA1c : ${virgule(d.dernier.hba1c)} % le ${date(d.dernier.date_bilan)}.`);
  }
  donnees.push(faits.nbMesures
    ? `Tension en auto-mesure : ${faits.systoliqueMoyenne}/${faits.diastoliqueMoyenne} en moyenne sur ${faits.nbMesures} mesures (seuil 135/85).`
    : 'Pas de mesure de tension à domicile.');

  // 2. Pourquoi ce niveau de risque
  const pourquoi = [];
  if (ia.statut === 'calcule') {
    pourquoi.push(`Le modèle estime le risque de MRC à 4 ans à ${virgule(ia.pourcent)} % (seuil d'alerte : ${MODELE.seuilAlerte * 100} %).`);
    const hausse = ia.contributions.filter(c => c.effet > 0.05).slice(0, 3).map(c => c.texte);
    pourquoi.push(hausse.length
      ? `Ce qui l'augmente le plus, par rapport au patient moyen : ${liste(hausse)}.`
      : 'Aucun facteur ne l\'augmente nettement par rapport au patient moyen.');
  } else if (ia.statut === 'mrc_presente') {
    pourquoi.push(`La MRC est installée (DFG ${faits.dfg} < 60) : le modèle de prévention ne s'applique plus.`);
    if (d.risqueDialyse) pourquoi.push(`Risque de dialyse ou de greffe (KFRE) : ${pourcent(d.risqueDialyse.deuxAns)} à 2 ans, ${pourcent(d.risqueDialyse.cinqAns)} à 5 ans.`);
  } else {
    pourquoi.push('Sans bilan, le risque ne peut pas être calculé.');
  }
  // Les règles cliniques déclenchées (la règle « risque IA » est déjà dite juste au-dessus)
  const regles = patient.analyse.alertes.filter(al => al.type !== 'risque_ia').map(al => al.message.replace(/\.$/, ''));
  if (regles.length) pourquoi.push(`Règle${regles.length > 1 ? 's' : ''} clinique${regles.length > 1 ? 's' : ''} déclenchée${regles.length > 1 ? 's' : ''} : ${regles.join(' ; ')}.`);

  // 3. Points à discuter : des questions, déclenchées par des seuils KDIGO précis
  const points = [];
  if (d.types.includes('depistage_retard')) points.push('Prescrire un bilan DFG + RAC (le dépistage annuel n\'est pas à jour) ?');
  if (d.ains && faits.dfg != null && faits.dfg < 60) points.push(`Le traitement par ${d.ains.medicament} peut-il être arrêté ou remplacé (AINS avec un DFG à ${faits.dfg}) ?`);
  if (faits.rac >= 30 && (patient.diabete || patient.hta)) {
    points.push(d.blocage
      ? `Le traitement par ${d.blocage.medicament} (blocage du système rénine-angiotensine) est-il à la dose maximale tolérée ?`
      : 'Un IEC ou un ARA2 est-il indiqué (albuminurie ≥ 30 mg/g) ?');
  }
  if (patient.diabete && faits.dfg != null && faits.dfg >= 20 && (faits.dfg < 60 || faits.rac >= 30) && !d.isglt2) {
    points.push('Un iSGLT2 (dapagliflozine, empagliflozine) est-il envisageable (diabète avec atteinte rénale) ?');
  }
  if (d.types.includes('hta_non_controlee')) points.push(`Le traitement antihypertenseur doit-il être renforcé (moyenne ${faits.systoliqueMoyenne}/${faits.diastoliqueMoyenne}) ?`);
  if (patient.diabete && d.dernier?.hba1c > 7) points.push(`L'équilibre glycémique est-il à optimiser (HbA1c ${virgule(d.dernier.hba1c)} %) ?`);
  if (d.types.includes('progression_rapide') || faits.rac > 300 || (faits.dfg != null && faits.dfg < 30) || d.risqueDialyse?.cinqAns >= 0.05) {
    points.push('Un avis néphrologique est-il nécessaire (voir le courrier ci-dessous) ?');
  }
  if (!points.length) points.push('Poursuivre la surveillance : DFG + RAC une fois par an.');

  return { donnees, pourquoi, points };
}

// ---------- Courrier d'adressage au néphrologue ----------
// Deux parties : le texte de la lettre (modifiable par le médecin) et les données jointes,
// mises en page dans le PDF (tableau des bilans, stade KDIGO, risque, traitements).
export function courrierNephro(patient) {
  const d = lireDossier(patient);
  const { faits, ia } = d;
  const femme = patient.sexe === 'F';
  const terrain = [patient.diabete && 'diabétique', patient.hta && 'hypertendu' + (femme ? 'e' : '')].filter(Boolean);
  const pente = faits.penteDfg != null && faits.penteDfg > 0 ? `${virgule(faits.penteDfg)} mL/min/1,73 m² par an` : null;
  const risque = ia.statut === 'mrc_presente' && d.risqueDialyse
    ? { titre: 'Risque de dialyse ou de greffe (KFRE)', valeurs: [[pourcent(d.risqueDialyse.deuxAns), 'à 2 ans'], [pourcent(d.risqueDialyse.cinqAns), 'à 5 ans']] }
    : ia.statut === 'calcule'
      ? { titre: 'Risque de MRC estimé par NéphroAlert', valeurs: [[`${virgule(ia.pourcent)} %`, 'à 4 ans']] }
      : null;

  const p = [];
  p.push('Cher confrère,');
  p.push(`Je vous adresse ${patient.nom}, ${femme ? 'patiente' : 'patient'} de ${patient.age} ans`
    + (terrain.length ? `, ${liste(terrain)}` : '') + `, que je suis pour ${ia.statut === 'mrc_presente' ? 'une maladie rénale chronique' : 'la prévention de la maladie rénale chronique'}.`);

  let etat;
  if (d.bilans.length > 1) {
    etat = `Son DFG est passé de ${d.premier.dfg} le ${date(d.premier.date_bilan)} à ${d.dernier.dfg} mL/min/1,73 m² le ${date(d.dernier.date_bilan)}`
      + (pente ? `, soit une baisse de ${pente}` : '') + `, avec un RAC actuel à ${d.dernier.rac} mg/g : stade KDIGO ${d.g} ${d.a} (${d.niveau}).`;
  } else if (d.dernier) {
    etat = `Son bilan du ${date(d.dernier.date_bilan)} montre un DFG à ${d.dernier.dfg} mL/min/1,73 m² et un RAC à ${d.dernier.rac} mg/g : stade KDIGO ${d.g} ${d.a} (${d.niveau}).`;
  } else {
    etat = 'Aucun bilan rénal n\'a encore été réalisé.';
  }
  if (faits.nbMesures) etat += ` En auto-mesure, sa tension moyenne est de ${faits.systoliqueMoyenne}/${faits.diastoliqueMoyenne} mmHg.`;
  if (risque) etat += ` ${risque.titre} : ${risque.valeurs.map(([v, q]) => `${v} ${q}`).join(', ')}.`;
  p.push(etat);

  // Le motif : les règles déclenchées, dans des mots de courrier
  const MOTIFS = {
    progression_rapide: 'une baisse rapide du DFG',
    mrc_confirmee: 'un DFG inférieur à 60 confirmé à plus de 3 mois d\'intervalle',
    albuminurie: `une albuminurie (RAC ${faits.rac} mg/g)`,
    nephrotoxique: d.ains ? `la prise de ${d.ains.medicament} malgré la baisse du DFG` : null,
    hta_non_controlee: 'une hypertension insuffisamment contrôlée',
  };
  const motifs = d.types.map(t => MOTIFS[t]).filter(Boolean);
  p.push((motifs.length ? `Je sollicite votre avis devant ${liste(motifs)}. ` : '')
    + 'Vous trouverez le détail des bilans et des traitements en annexe de ce courrier.');
  p.push('Je vous remercie de bien vouloir me donner votre avis sur le bilan à compléter et sur la prise en charge néphroprotectrice.');
  p.push('Bien confraternellement,');

  return {
    corps: p.join('\n\n'),
    annexe: {
      identite: `${femme ? 'Femme' : 'Homme'}, ${patient.age} ans` + (terrain.length ? ` · ${liste(terrain)}` : ''),
      bilans: d.bilans.map(b => ({ date: date(b.date_bilan), creatinine: b.creatinine, dfg: b.dfg, rac: b.rac, hba1c: b.hba1c != null ? virgule(b.hba1c) : null })),
      stade: d.g ? { code: `${d.g} ${d.a}`, niveau: d.niveau, n: niveauKdigo(d.g, d.a) } : null,
      pente,
      tension: faits.nbMesures ? `${faits.systoliqueMoyenne}/${faits.diastoliqueMoyenne} mmHg (${faits.nbMesures} mesures)` : null,
      traitements: patient.prescriptions.map(x => ({ nom: x.medicament, ains: x.est_ains })),
      risque,
    },
  };
}
