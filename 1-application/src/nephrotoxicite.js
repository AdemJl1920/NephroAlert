// nephrotoxicite.js : le contrôle des médicaments néphrotoxiques (lot D)
// Utilisé deux fois : par le médecin quand il rédige l'ordonnance, par le pharmacien quand il la délivre.
// La liste est dans nephrotoxiques.json (hors du code, comme regles.json) et doit être validée par un médecin.
// Le contrôle AVERTIT, il ne bloque jamais : la décision reste au médecin et au pharmacien.
import LISTE from './nephrotoxiques.json';

// « Ibuprofène 400 mg » contient « ibuprofene » ? (sans accents ni majuscules)
const simple = texte => texte.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const contient = (medicament, motsCles) => motsCles.some(m => simple(medicament).includes(simple(m)));

export const estAins = medicament => LISTE.medicaments.some(c => c.ains && contient(medicament, c.motsCles));

// lignes : les médicaments de l'ordonnance ; dfg : le dernier DFG (ou null) ;
// enCours : les traitements que le patient prend déjà (pour les associations)
// Renvoie [{ medicament, niveau, message, source }] : niveau = 'contre-indique', 'eviter' ou 'adapter'
export function verifierOrdonnance(lignes, dfg, enCours = []) {
  const avertissements = [];
  for (const ligne of lignes.filter(Boolean)) {
    for (const classe of LISTE.medicaments) {
      if (!contient(ligne, classe.motsCles)) continue;
      // La règle la plus stricte qui s'applique (les règles sont rangées du DFG le plus bas au plus haut)
      const regle = dfg == null ? null : classe.regles.find(r => dfg < r.dfgMax);
      if (regle) avertissements.push({ medicament: ligne, niveau: regle.niveau, message: regle.message, source: classe.source });
      else if (dfg == null) avertissements.push({ medicament: ligne, niveau: 'adapter', message: `${classe.classe} : aucun DFG connu, contrôler la fonction rénale avant de délivrer.`, source: classe.source });
    }
  }
  // Les associations : chaque groupe doit être présent dans l'ordonnance OU les traitements en cours
  const tout = [...lignes, ...enCours].filter(Boolean);
  for (const a of LISTE.associations) {
    if (a.groupes.every(g => tout.some(m => contient(m, g))) && lignes.some(l => a.groupes.some(g => contient(l, g)))) {
      avertissements.push({ medicament: 'Association', niveau: a.niveau, message: a.message, source: a.source });
    }
  }
  return avertissements;
}

export const SOURCES = LISTE._sources;
export const LIBELLE_NIVEAU = { 'contre-indique': 'Contre-indiqué', eviter: 'À éviter', adapter: 'Dose à adapter' };
