// moteur.js : le moteur de décision de NéphroAlert
// Deux étages :
//   1) l'IA apprise (modeleIA.js) calcule un risque de MRC ;
//   2) le moteur de règles json-rules-engine lit regles.json et décide des alertes.
// Le code ne contient AUCUN seuil clinique : ils sont tous dans regles.json,
// qu'un médecin peut relire et modifier sans toucher au programme.
import { Engine } from 'json-rules-engine';
import REGLES from './regles.json';
import { predireRisque, MODELE } from './modeleIA';

const JOUR = 24 * 60 * 60 * 1000;
const joursEntre = (a, b) => (new Date(b) - new Date(a)) / JOUR;

// Le moteur est construit une seule fois, avec les 8 règles du fichier JSON
const moteur = new Engine([], { allowUndefinedFacts: true });
for (const r of REGLES) moteur.addRule({ name: r.name, conditions: r.conditions, event: r.event });

// Étape 1 : transformer les données brutes du patient en "faits" simples
function calculerFaits(patient, bilans, mesures, prescriptions, aujourdhui) {
  const tries = [...bilans].sort((a, b) => new Date(a.date_bilan) - new Date(b.date_bilan));
  const dernier = tries.at(-1);

  // Pente du DFG : baisse par an entre un bilan d'au moins 6 mois plus ancien et le dernier
  let penteDfg = null;
  const reference = dernier && tries.find(b => joursEntre(b.date_bilan, dernier.date_bilan) >= 180);
  if (reference) {
    const annees = joursEntre(reference.date_bilan, dernier.date_bilan) / 365;
    penteDfg = Math.round(((reference.dfg - dernier.dfg) / annees) * 10) / 10;
  }

  // Moyenne des 7 dernières auto-mesures de tension (biocapteur)
  const tensions = [...mesures]
    .filter(m => m.systolique && m.diastolique)
    .sort((a, b) => new Date(b.date_mesure) - new Date(a.date_mesure))
    .slice(0, 7);
  const moy = cle => tensions.length ? Math.round(tensions.reduce((s, m) => s + m[cle], 0) / tensions.length) : null;

  const ains = prescriptions.find(p => p.est_ains);
  const ia = predireRisque(patient, dernier);

  return {
    ia, // gardé pour l'affichage, pas utilisé par les règles
    faits: {
      aRisque: Boolean(patient.diabete || patient.hta),
      aUnBilan: Boolean(dernier),
      dateBilan: dernier?.date_bilan ?? null,
      joursDepuisBilan: dernier ? Math.round(joursEntre(dernier.date_bilan, aujourdhui)) : null,
      dfg: dernier ? Number(dernier.dfg) : null,
      rac: dernier ? Number(dernier.rac) : null,
      dfgBasIlYa3Mois: Boolean(dernier && tries.some(b => b.dfg < 60 && joursEntre(b.date_bilan, dernier.date_bilan) >= 90)),
      penteDfg,
      penteDfgTexte: penteDfg == null ? null : String(penteDfg).replace('.', ','),
      ainsPrescrit: Boolean(ains),
      nomAins: ains?.medicament ?? null,
      nbMesures: tensions.length,
      systoliqueMoyenne: moy('systolique'),
      diastoliqueMoyenne: moy('diastolique'),
      risqueIA: ia.statut === 'calcule' ? ia.proba : null,
      risqueIApourcent: ia.statut === 'calcule' ? String(ia.pourcent).replace('.', ',') : null,
    },
  };
}

// Remplace {nomDuFait} dans un message par sa valeur
const remplir = (texte, faits) => texte.replace(/\{(\w+)\}/g, (_, cle) => faits[cle] ?? '?');

// Étape 2 : lancer le moteur de règles. C'est asynchrone (json-rules-engine renvoie une promesse).
export async function analyserPatient(patient, bilans, mesures, prescriptions, aujourdhui = new Date()) {
  const { ia, faits } = calculerFaits(patient, bilans, mesures, prescriptions, aujourdhui);
  const { events } = await moteur.run(faits);
  const alertes = events.map(e => ({ type: e.type, message: remplir(e.params.message, faits) }));

  // Ce qu'on affiche : niveau, valeur de la jauge, facteurs
  let niveau, score, facteurs;
  if (ia.statut === 'calcule') {
    score = ia.pourcent;
    niveau = ia.alerte ? 'eleve' : ia.proba >= MODELE.seuilVigilance ? 'moyen' : 'faible';
    facteurs = ia.contributions.filter(c => c.effet > 0.1).map(c => c.texte);
  } else if (ia.statut === 'mrc_presente') {
    score = null; niveau = 'eleve';
    facteurs = [`MRC déjà présente : DFG ${faits.dfg}`];
  } else {
    score = null; niveau = 'moyen';
    facteurs = ['Aucun bilan : risque impossible à calculer'];
  }

  // ordre : sert à trier la liste (les MRC en tête, puis par risque décroissant)
  const ordre = ia.statut === 'mrc_presente' ? 200 : ia.statut === 'pas_de_bilan' ? 150 : score;
  return { alertes, ia, faits, score, niveau, facteurs, ordre };
}
