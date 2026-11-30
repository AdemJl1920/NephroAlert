// moteur.js : le moteur de décision de NéphroAlert
// Entrée : un patient et ses données. Sortie : alertes proposées + score de risque.

const JOUR = 24 * 60 * 60 * 1000;
const joursEntre = (a, b) => (new Date(b) - new Date(a)) / JOUR;

export function analyserPatient(patient, bilans, mesures, prescriptions, aujourdhui = new Date()) {
  const alertes = [];   // les alertes proposées au médecin
  const facteurs = [];  // l'explication du score (IA explicable)
  let score = 0;

  // On trie les bilans du plus ancien au plus récent
  const tries = [...bilans].sort((a, b) => new Date(a.date_bilan) - new Date(b.date_bilan));
  const dernier = tries.at(-1);
  const aRisque = patient.diabete || patient.hta;

  // --- Facteurs de terrain (prévention primaire) ---
  if (patient.diabete) { score += 10; facteurs.push('diabète'); }
  if (patient.hta) { score += 10; facteurs.push('HTA'); }
  if (patient.age >= 60) { score += 10; facteurs.push('âge ≥ 60 ans'); }

  // --- Règle 1 : dépistage en retard (prévention secondaire) ---
  if (aRisque && (!dernier || joursEntre(dernier.date_bilan, aujourdhui) > 365)) {
    alertes.push({
      type: 'depistage_retard',
      message: dernier
        ? `Dernier bilan rénal il y a plus de 12 mois (${dernier.date_bilan}).`
        : 'Patient à risque jamais dépisté (aucun bilan DFG + RAC).',
    });
    score += 10; facteurs.push('dépistage en retard');
  }

  if (dernier) {
    // --- Règle 2 : MRC confirmée (DFG < 60 sur 2 mesures espacées de 3 mois) ---
    const ancienBas = tries.find(b => b.dfg < 60 && joursEntre(b.date_bilan, dernier.date_bilan) >= 90);
    if (dernier.dfg < 60 && ancienBas) {
      alertes.push({ type: 'mrc_confirmee', message: `DFG < 60 confirmé sur deux bilans (${ancienBas.dfg} puis ${dernier.dfg}).` });
    }
    if (dernier.dfg < 45) { score += 30; facteurs.push(`DFG ${dernier.dfg} (< 45)`); }
    else if (dernier.dfg < 60) { score += 20; facteurs.push(`DFG ${dernier.dfg} (< 60)`); }

    // --- Règle 3 : albuminurie (RAC ≥ 30 mg/g) ---
    if (dernier.rac >= 30) {
      alertes.push({ type: 'albuminurie', message: `RAC à ${dernier.rac} mg/g (seuil : 30).` });
      score += dernier.rac >= 300 ? 25 : 15; facteurs.push(`RAC ${dernier.rac} mg/g`);
    }

    // --- Règle 4 : progression rapide (baisse du DFG > 5 par an) ---
    const reference = tries.find(b => joursEntre(b.date_bilan, dernier.date_bilan) >= 180);
    if (reference) {
      const annees = joursEntre(reference.date_bilan, dernier.date_bilan) / 365;
      const pente = (reference.dfg - dernier.dfg) / annees;
      if (pente > 5) {
        alertes.push({ type: 'progression_rapide', message: `DFG en baisse de ${pente.toFixed(1)} par an : avis néphrologique suggéré.` });
        score += 15; facteurs.push(`pente du DFG −${pente.toFixed(1)}/an`);
      }
    }

    // --- Règle 5 : médicament néphrotoxique (AINS + DFG < 60) ---
    const ains = prescriptions.find(p => p.est_ains);
    if (ains && dernier.dfg < 60) {
      alertes.push({ type: 'nephrotoxique', message: `${ains.medicament} prescrit avec un DFG à ${dernier.dfg}.` });
      score += 5; facteurs.push('AINS prescrit');
    }

    if (dernier.hba1c > 8) { score += 10; facteurs.push(`HbA1c ${dernier.hba1c} %`); }
  }

  // --- Règle 6 : HTA non contrôlée (moyenne des 7 dernières auto-mesures) ---
  const tensions = [...mesures]
    .filter(m => m.systolique && m.diastolique)
    .sort((a, b) => new Date(b.date_mesure) - new Date(a.date_mesure))
    .slice(0, 7);
  if (tensions.length >= 3) {
    const moy = cle => Math.round(tensions.reduce((s, m) => s + m[cle], 0) / tensions.length);
    const sys = moy('systolique'), dia = moy('diastolique');
    if (sys >= 135 || dia >= 85) {
      alertes.push({ type: 'hta_non_controlee', message: `Tension moyenne en auto-mesure : ${sys}/${dia} (seuil : 135/85).` });
      score += 10; facteurs.push(`tension moyenne ${sys}/${dia}`);
    }
  }

  return { alertes, score: Math.min(score, 100), facteurs };
}
