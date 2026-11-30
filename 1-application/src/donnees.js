// donnees.js : tout ce qui lit ou écrit dans la base Supabase
import { supabase } from './supabase';
import { analyserPatient } from './moteur';

// Charge les 8 tables, puis regroupe les données par patient
export async function chargerTout() {
  const [p, b, m, pr, a, rp, co, de] = await Promise.all([
    supabase.from('patients').select('*').order('nom'),
    supabase.from('bilans_labo').select('*').order('date_bilan'),
    supabase.from('mesures_capteur').select('*').order('date_mesure'),
    supabase.from('prescriptions').select('*'),
    supabase.from('alertes').select('*').order('created_at'),
    supabase.from('rappels').select('*').order('envoye_le', { ascending: false }),
    supabase.from('consentements').select('*'),
    supabase.from('demandes_donnees').select('*').order('cree_le', { ascending: false }),
  ]);
  const erreur = [p, b, m, pr, a, rp, co, de].find(r => r.error)?.error;
  if (erreur) throw erreur;

  // analyserPatient est asynchrone (moteur de règles) : on attend tous les patients en parallèle
  return Promise.all(p.data.map(async patient => {
    const du = liste => liste.filter(x => x.patient_id === patient.id);
    const bilans = du(b.data), mesures = du(m.data), prescriptions = du(pr.data);
    return {
      ...patient, bilans, mesures, prescriptions,
      alertes: du(a.data),
      rappels: du(rp.data),
      consentements: du(co.data),
      demandes: du(de.data),
      analyse: await analyserPatient(patient, bilans, mesures, prescriptions),
    };
  }));
}

// Enregistre dans la table "alertes" celles que le moteur propose
// et qui n'existent pas encore pour ce patient (même type).
let synchro = null; // évite un double enregistrement si deux appels arrivent en même temps
export function synchroniserAlertes(patients) {
  if (synchro) return synchro;
  const nouvelles = [];
  for (const p of patients) {
    for (const al of p.analyse.alertes) {
      if (!p.alertes.some(x => x.type === al.type)) {
        nouvelles.push({
          patient_id: p.id, type: al.type, message: al.message,
          score_ia: p.analyse.score, facteurs: p.analyse.facteurs.join(', '),
        });
      }
    }
  }
  if (nouvelles.length === 0) return Promise.resolve(false);
  synchro = supabase.from('alertes').insert(nouvelles)
    .then(({ error }) => { if (error) throw error; return true; })
    .finally(() => { synchro = null; });
  return synchro;
}

// Le médecin valide ou rejette une alerte (humain dans la boucle)
export async function deciderAlerte(id, statut) {
  const { error } = await supabase.from('alertes')
    .update({ statut, decide_le: new Date().toISOString() }).eq('id', id);
  if (error) throw error;
}

// Nouveau bilan : le médecin saisit la créatinine, le DFG est calculé (CKD-EPI 2021) avant l'envoi
export async function ajouterBilan(patient_id, { creatinine, dfg, rac, hba1c }) {
  const { error } = await supabase.from('bilans_labo')
    .insert({ patient_id, date_bilan: new Date().toISOString().slice(0, 10), creatinine, dfg, rac, hba1c: hba1c || null });
  if (error) throw error;
}

export async function ajouterMesure(patient_id, systolique, diastolique) {
  const { error } = await supabase.from('mesures_capteur')
    .insert({ patient_id, systolique, diastolique });
  if (error) throw error;
}

// ---------- Import des résultats du laboratoire (fichier CSV) ----------
export async function importerBilans(lignes) {
  const { error } = await supabase.from('bilans_labo').insert(lignes);
  if (error) throw error;
}

// ---------- Rappels envoyés au patient (message dans l'application, SMS simulé) ----------
export async function envoyerRappels(rappels) {
  const { error } = await supabase.from('rappels').insert(rappels);
  if (error) throw error;
}
export async function marquerLus(ids) {
  if (!ids.length) return;
  const { error } = await supabase.from('rappels').update({ lu_le: new Date().toISOString() }).in('id', ids);
  if (error) throw error;
}

// ---------- Consentement et droits du patient sur ses données ----------
export async function accepterConsentement(patient_id) {
  const { error } = await supabase.from('consentements').insert({ patient_id, version: '1.0' });
  if (error) throw error;
}
export async function demanderSuppression(patient_id, commentaire) {
  const { error } = await supabase.from('demandes_donnees').insert({ patient_id, type: 'suppression', commentaire });
  if (error) throw error;
}
export async function traiterDemande(id) {
  const { error } = await supabase.from('demandes_donnees').update({ statut: 'traitee' }).eq('id', id);
  if (error) throw error;
}
