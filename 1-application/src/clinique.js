// clinique.js : les formules médicales de référence, sans IA.
// Tout se calcule dans le navigateur, à partir des valeurs du dossier.

// DFG par CKD-EPI 2021 (sans race), créatinine en µmol/L comme dans les bilans tunisiens.
export function dfgCkdEpi(creatinineUmol, age, sexe) {
  const scr = creatinineUmol / 88.4; // µmol/L -> mg/dL
  const femme = sexe === 'F';
  const k = femme ? 0.7 : 0.9;
  const a = femme ? -0.241 : -0.302;
  const dfg = 142 * Math.min(scr / k, 1) ** a * Math.max(scr / k, 1) ** -1.2 * 0.9938 ** age * (femme ? 1.012 : 1);
  return Math.round(dfg);
}

// Classification KDIGO 2012 : stade G (DFG) et stade A (albuminurie, RAC en mg/g)
export const STADES_G = [
  { code: 'G1', min: 90, libelle: '≥ 90' },
  { code: 'G2', min: 60, libelle: '60–89' },
  { code: 'G3a', min: 45, libelle: '45–59' },
  { code: 'G3b', min: 30, libelle: '30–44' },
  { code: 'G4', min: 15, libelle: '15–29' },
  { code: 'G5', min: 0, libelle: '< 15' },
];
export const STADES_A = [
  { code: 'A1', libelle: '< 30' },
  { code: 'A2', libelle: '30–300' },
  { code: 'A3', libelle: '> 300' },
];
export const stadeG = dfg => STADES_G.find(s => dfg >= s.min).code;
export const stadeA = rac => (rac < 30 ? 'A1' : rac <= 300 ? 'A2' : 'A3');

// Couleur de chaque case du tableau KDIGO (risque de progression) :
// 0 = faible (vert), 1 = modéré (jaune), 2 = élevé (orange), 3 = très élevé (rouge)
const GRILLE = {
  G1: [0, 1, 2], G2: [0, 1, 2], G3a: [1, 2, 3], G3b: [2, 3, 3], G4: [3, 3, 3], G5: [3, 3, 3],
};
export const niveauKdigo = (g, a) => GRILLE[g][['A1', 'A2', 'A3'].indexOf(a)];
export const NIVEAUX_KDIGO = ['Risque faible', 'Risque modéré', 'Risque élevé', 'Risque très élevé'];

// KFRE (Tangri 2016), version 4 variables, calibrage hors Amérique du Nord.
// Risque d'insuffisance rénale terminale (dialyse ou greffe) à 2 et 5 ans.
// Valide seulement si la MRC est installée (DFG < 60) et le RAC connu.
export function kfre(age, sexe, dfg, rac) {
  if (!(dfg < 60) || !(rac > 0)) return null;
  const L = -0.2201 * (age / 10 - 7.036)
    + 0.2467 * ((sexe === 'H' ? 1 : 0) - 0.5642)
    - 0.5567 * (dfg / 5 - 7.222)
    + 0.4510 * (Math.log(rac) - 5.137);
  const risque = s0 => 1 - s0 ** Math.exp(L);
  return { deuxAns: risque(0.9832), cinqAns: risque(0.9365) };
}

// Un pourcentage à la française : 7,2 %
export const pourcent = (p, dec = 1) => `${(p * 100).toFixed(dec).replace('.', ',')} %`;

// Fréquence de suivi conseillée par KDIGO 2012 (nombre de bilans DFG + RAC par an), selon la case G × A
const SUIVI = {
  G1: [1, 1, 2], G2: [1, 1, 2], G3a: [1, 2, 3], G3b: [2, 3, 3], G4: [3, 3, 4], G5: [4, 4, 4],
};
export const bilansParAn = (dfg, rac) => SUIVI[stadeG(dfg)][['A1', 'A2', 'A3'].indexOf(stadeA(rac))];

// Date du prochain bilan : dernier bilan + (12 / fréquence) mois. Sans bilan : à faire maintenant.
export function prochainBilan(dernier) {
  if (!dernier) return { date: new Date(), parAn: 1, enRetard: true };
  const parAn = bilansParAn(Number(dernier.dfg), Number(dernier.rac));
  const date = new Date(dernier.date_bilan);
  date.setMonth(date.getMonth() + Math.round(12 / parAn));
  return { date, parAn, enRetard: date < new Date() };
}
