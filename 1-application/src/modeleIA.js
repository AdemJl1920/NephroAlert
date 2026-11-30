// modeleIA.js : le modèle d'IA de NéphroAlert
// Régression logistique apprise sur la cohorte CHARLS (Chine) : 6 337 adultes de 45 ans et plus
// au rein encore normal en 2011, dont 252 ont développé une MRC en 2015. Coefficients copiés de
// entrainer_charls.py. Validé ensuite sur une autre population : la cohorte Tawam (Émirats).
// Le modèle prédit le risque qu'un patient au DFG encore >= 60 développe une MRC dans les 4 ans.

export const MODELE = {
  nom: 'Régression logistique (cohorte CHARLS)',
  intercept: 1.4047,
  coefficients: { age: 0.0267, homme: 0.007, diabete: 0.3034, hta: 0.1289, dfg: -0.0696 },
  // Moyennes de la cohorte d'apprentissage : le "patient de référence" pour l'explication
  moyennes: { age: 58.85, homme: 0.46, diabete: 0.15, hta: 0.4, dfg: 97.25 },
  seuilAlerte: 0.04,        // 4 % = taux moyen de MRC à 4 ans ; au-dessus, alerte IA
  seuilVigilance: 0.02,     // entre 2 et 4 % : risque modéré
  horizon: '4 ans',
  // Résultats mesurés par entrainer_charls.py (les données CHARLS ne sont pas publiées dans l'application)
  charls: { n: 1902, cas: 76, auc: 0.768, aucIc95: [0.704, 0.827], aucValidationCroisee: 0.758, vp: 50, fn: 26, fp: 502, vn: 1324 },
  auc: 0.758,               // AUC affichée : la validation croisée, la plus prudente
};

// Comment afficher une valeur : les variables oui/non n'ont pas de nombre
const TEXTE = {
  age: v => `Âge ${v} ans`, homme: () => 'Sexe masculin', diabete: () => 'Diabète', hta: () => 'HTA',
  dfg: v => `DFG ${Math.round(v)}`,
};

const LIBELLES = { age: 'Âge', homme: 'Sexe masculin', diabete: 'Diabète', hta: 'HTA', dfg: 'DFG' };

// Probabilité pour un jeu de variables déjà prêt (sert aussi à l'onglet Évaluation)
export function probabilite(x) {
  let z = MODELE.intercept;
  for (const [v, coef] of Object.entries(MODELE.coefficients)) z += coef * x[v];
  return 1 / (1 + Math.exp(-z));
}

// patient : ligne de la table patients ; dernier : dernier bilan
export function predireRisque(patient, dernier) {
  // 1. Le modèle a besoin d'un DFG. Sans bilan, on ne peut rien prédire.
  if (!dernier) return { statut: 'pas_de_bilan' };

  // 2. Hors du domaine d'apprentissage : la MRC est déjà là, prédire son apparition n'a pas de sens.
  //    Ce sont alors les règles KDIGO du moteur qui prennent le relais.
  if (dernier.dfg < 60) return { statut: 'mrc_presente' };

  // 3. Les 5 variables, dans les mêmes unités qu'à l'apprentissage
  const x = {
    age: patient.age,
    homme: patient.sexe === 'H' ? 1 : 0,
    diabete: patient.diabete ? 1 : 0,
    hta: patient.hta ? 1 : 0,
    dfg: Number(dernier.dfg),
  };

  // 4. Le calcul : z = intercept + somme(coef × valeur), puis probabilité = 1 / (1 + e^-z)
  const proba = probabilite(x);

  // 5. L'explication : combien chaque variable éloigne ce patient du patient moyen.
  //    Une contribution positive augmente le risque, une négative le diminue.
  const contributions = Object.entries(MODELE.coefficients)
    .map(([v, coef]) => ({
      variable: v,
      libelle: LIBELLES[v],
      valeur: x[v],
      texte: TEXTE[v](x[v]),
      effet: coef * (x[v] - MODELE.moyennes[v]),
    }))
    .sort((a, b) => Math.abs(b.effet) - Math.abs(a.effet));

  return {
    statut: 'calcule',
    proba,
    pourcent: Math.round(proba * 1000) / 10, // une décimale : les risques à 4 ans sont petits
    alerte: proba >= MODELE.seuilAlerte,
    contributions,
    remplacees: [], // plus aucune donnée à remplacer : le modèle n'utilise ni HbA1c ni tension mesurée
  };
}
