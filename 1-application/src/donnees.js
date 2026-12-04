// donnees.js : tout ce qui lit ou écrit dans la base Supabase
import { supabase } from './supabase';
import { analyserPatient } from './moteur';

// Lot B : les tables du suivi à domicile. Si le fichier 08 n'a pas encore été exécuté dans Supabase,
// la table n'existe pas : on continue avec une liste vide au lieu de bloquer toute l'application.
export const tableAbsente = e => !!e && (e.code === 'PGRST205' || e.code === '42P01');
// La date du jour à l'heure locale (en Tunisie, toISOString() donnerait encore « hier » entre minuit et 1 h)
export const jourLocal = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
async function lireOptionnel(requete) {
  const r = await requete;
  return tableAbsente(r.error) ? { data: [], error: null } : r;
}

// Charge les tables, puis regroupe les données par patient
export async function chargerTout() {
  const [p, b, m, pr, a, rp, co, de, pi, q, se, ms, rv, rn, or, av, ai] = await Promise.all([
    supabase.from('patients').select('*').order('nom'),
    supabase.from('bilans_labo').select('*').order('date_bilan'),
    supabase.from('mesures_capteur').select('*').order('date_mesure'),
    supabase.from('prescriptions').select('*'),
    supabase.from('alertes').select('*').order('created_at'),
    supabase.from('rappels').select('*').order('envoye_le', { ascending: false }),
    supabase.from('consentements').select('*'),
    supabase.from('demandes_donnees').select('*').order('cree_le', { ascending: false }),
    lireOptionnel(supabase.from('prises').select('*')),
    lireOptionnel(supabase.from('questionnaires').select('*').order('rempli_le', { ascending: false })),
    lireOptionnel(supabase.from('seuils').select('*')),
    // Lot C (fichier 09) : les échanges
    lireOptionnel(supabase.from('messages').select('*').order('envoye_le', { ascending: false })),
    lireOptionnel(supabase.from('rendez_vous').select('*').order('cree_le', { ascending: false })),
    lireOptionnel(supabase.from('demandes_renouvellement').select('*').order('cree_le', { ascending: false })),
    // Lot D (fichier 10) : le réseau de soins
    lireOptionnel(supabase.from('ordonnances').select('*, ordonnance_lignes(*)').order('cree_le', { ascending: false })),
    lireOptionnel(supabase.from('avis_nephro').select('*').order('demande_le', { ascending: false })),
    lireOptionnel(supabase.from('aidants').select('*')),
  ]);
  const erreur = [p, b, m, pr, a, rp, co, de, pi, q, se, ms, rv, rn, or, av, ai].find(r => r.error)?.error;
  if (erreur) throw erreur;

  // analyserPatient est asynchrone (moteur de règles) : on attend tous les patients en parallèle
  return Promise.all(p.data.map(async patient => {
    const du = liste => liste.filter(x => x.patient_id === patient.id);
    const bilans = du(b.data), mesures = du(m.data), prescriptions = du(pr.data);
    const suivi = { prises: du(pi.data), questionnaires: du(q.data), seuils: du(se.data)[0] ?? null };
    return {
      ...patient, bilans, mesures, prescriptions, ...suivi,
      alertes: du(a.data),
      rappels: du(rp.data),
      consentements: du(co.data),
      demandes: du(de.data),
      messages: du(ms.data), rendezVous: du(rv.data), renouvellements: du(rn.data),
      ordonnances: du(or.data), avis: du(av.data), aidants: du(ai.data),
      analyse: await analyserPatient(patient, bilans, mesures, prescriptions, new Date(), suivi),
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

// ---------- Lot B : suivi à domicile ----------
// Une mesure de glycémie (g/L) ou de poids (kg) : champ = 'glycemie' ou 'poids'
export async function ajouterValeur(patient_id, champ, valeur) {
  if (!['glycemie', 'poids'].includes(champ)) throw new Error('Mesure inconnue');
  const { error } = await supabase.from('mesures_capteur').insert({ patient_id, [champ]: valeur });
  if (error) throw error;
}
// Le patient note une prise : « pris » ou « oublié ». S'il change d'avis, la ligne du jour est remplacée.
export async function noterPrise(patient_id, prescription_id, moment, statut) {
  const jour = jourLocal();
  const { error } = await supabase.from('prises')
    .upsert({ patient_id, prescription_id, jour, moment, statut, note_le: new Date().toISOString() }, { onConflict: 'prescription_id,jour,moment' });
  if (error) throw error;
}
export async function envoyerQuestionnaire(patient_id, reponses) {
  const { error } = await supabase.from('questionnaires').insert({ patient_id, ...reponses });
  if (error) throw error;
}
// Le médecin règle les cibles d'un patient (une seule ligne par patient, remplacée à chaque réglage)
export async function enregistrerSeuils(patient_id, seuils) {
  const { error } = await supabase.from('seuils')
    .upsert({ patient_id, ...seuils, modifie_le: new Date().toISOString() }, { onConflict: 'patient_id' });
  if (error) throw error;
}

// ---------- Lot C : les échanges patient ↔ médecin ----------
// Le patient écrit à son médecin (le médecin répond par envoyerRappels, type « message »)
export async function envoyerMessage(patient_id, texte) {
  const { error } = await supabase.from('messages').insert({ patient_id, texte });
  if (error) throw error;
}
// Le médecin ouvre la conversation : les messages du patient passent en « lu »
export async function marquerMessagesLus(ids) {
  if (!ids.length) return;
  const { error } = await supabase.from('messages').update({ lu_le: new Date().toISOString() }).in('id', ids);
  if (error) throw error;
}

// Rendez-vous : le patient demande (deux créneaux), le médecin confirme l'un des deux ou refuse
export async function demanderRendezVous(patient_id, { motif, type, creneau_1, creneau_2 }) {
  const { error } = await supabase.from('rendez_vous').insert({ patient_id, motif, type, creneau_1, creneau_2 });
  if (error) throw error;
}
// Lien Jitsi : un nom de salle impossible à deviner. Serveur public = DÉMO SEULEMENT.
const lienJitsi = () => `https://meet.jit.si/yaqadha-${crypto.randomUUID()}`;
export async function confirmerRendezVous(rdv, date_rdv, note_medecin) {
  const { error } = await supabase.from('rendez_vous').update({
    statut: 'confirme', date_rdv, note_medecin: note_medecin || null,
    lien_video: rdv.type === 'video' ? lienJitsi() : null, decide_le: new Date().toISOString(),
  }).eq('id', rdv.id);
  if (error) throw error;
}
// Annuler : par le patient, ou refus du médecin (avec un mot d'explication)
export async function annulerRendezVous(id, note_medecin) {
  const changement = { statut: 'annule', decide_le: new Date().toISOString() };
  if (note_medecin !== undefined) changement.note_medecin = note_medecin || null;
  const { error } = await supabase.from('rendez_vous').update(changement).eq('id', id);
  if (error) throw error;
}

// Renouvellement : le patient demande, le médecin accepte (la prescription reprend la date du jour) ou refuse
export async function demanderRenouvellement(patient_id, prescription_id, message) {
  const { error } = await supabase.from('demandes_renouvellement').insert({ patient_id, prescription_id, message: message || null });
  if (error) throw error;
}
export async function deciderRenouvellement(demande, statut, reponse) {
  if (statut === 'acceptee') {
    const { error } = await supabase.from('prescriptions').update({ date_prescription: jourLocal() }).eq('id', demande.prescription_id);
    if (error) throw error;
  }
  const { error } = await supabase.from('demandes_renouvellement')
    .update({ statut, reponse: reponse || null, decide_le: new Date().toISOString() }).eq('id', demande.id);
  if (error) throw error;
}

// ---------- Lot D : le réseau de soins ----------
// Le type de compte connecté. Chaque table de comptes ne renvoie que la ligne du compte connecté
// (on filtre aussi par user_id : la liste des pharmacies est lisible par tous).
export async function typeDeCompte(user_id) {
  const cherche = table => lireOptionnel(supabase.from(table).select('user_id').eq('user_id', user_id));
  const [m, ph, n, ai] = await Promise.all([cherche('medecins'), cherche('pharmacies'), cherche('nephrologues'), cherche('aidants')]);
  if (m.data?.length) return 'medecin';
  if (ph.data?.length) return 'pharmacie';
  if (n.data?.length) return 'nephrologue';
  if (ai.data?.length) return 'aidant';
  return 'patient';
}

export async function chargerPharmacies() {
  const r = await lireOptionnel(supabase.from('pharmacies').select('*').order('nom'));
  if (r.error) throw r.error;
  return r.data;
}
// Le patient choisit sa pharmacie habituelle (fonction SQL : il ne peut changer que ce champ)
export async function choisirPharmacie(pharmacie_id) {
  const { error } = await supabase.rpc('choisir_pharmacie', { p_pharmacie: pharmacie_id });
  if (error) throw error;
}

// Le médecin signe une ordonnance : l'ordonnance, puis les traitements, puis les lignes reliées aux traitements.
// Les identifiants sont créés ici : pas besoin de relire la base entre deux étapes.
export async function signerOrdonnance(patient, { pharmacie_id, lignes, dfg, alertes }) {
  const ordonnance_id = crypto.randomUUID();
  const { error: e1 } = await supabase.from('ordonnances').insert({
    id: ordonnance_id, patient_id: patient.id, pharmacie_id,
    patient_nom: patient.nom, patient_age: patient.age ?? null, dfg_au_moment: dfg ?? null, alertes,
  });
  if (e1) throw e1;
  const avecId = lignes.map(l => ({ ...l, prescription_id: crypto.randomUUID() }));
  const { error: e2 } = await supabase.from('prescriptions').insert(avecId.map(l => ({
    id: l.prescription_id, patient_id: patient.id, medicament: `${l.medicament}`, est_ains: l.est_ains, date_prescription: jourLocal(),
  })));
  if (e2) throw e2;
  const { error: e3 } = await supabase.from('ordonnance_lignes').insert(avecId.map(l => ({
    ordonnance_id, medicament: l.medicament, posologie: l.posologie, duree_jours: l.duree_jours || null, prescription_id: l.prescription_id,
  })));
  if (e3) throw e3;
}
// Le pharmacien délivre, ou refuse en expliquant pourquoi
export async function traiterOrdonnance(id, statut, motif_refus) {
  const { error } = await supabase.from('ordonnances')
    .update({ statut, motif_refus: statut === 'refusee' ? motif_refus : null, traitee_le: new Date().toISOString() }).eq('id', id);
  if (error) throw error;
}
// Ce que voit la pharmacie : ses ordonnances seulement (règles RLS)
export async function chargerOrdonnancesPharmacie() {
  const { data, error } = await supabase.from('ordonnances').select('*, ordonnance_lignes(*)').order('cree_le', { ascending: false });
  if (error) throw error;
  return data;
}

// Télé-expertise : le généraliste demande un avis, le néphrologue répond
export async function demanderAvis(patient_id, question) {
  const { error } = await supabase.from('avis_nephro').insert({ patient_id, question });
  if (error) throw error;
}
export async function repondreAvis(id, reponse, repondu_par) {
  const { error } = await supabase.from('avis_nephro')
    .update({ reponse, statut: 'repondu', repondu_le: new Date().toISOString(), repondu_par }).eq('id', id);
  if (error) throw error;
}

// Le patient retire l'accès d'un aidant
export async function retirerAidant(id) {
  const { error } = await supabase.from('aidants').update({ revoque_le: new Date().toISOString() }).eq('id', id);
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
// Lot D : la version 2.0 mentionne la pharmacie, le néphrologue et l'aidant. Un patient qui n'a accepté que la 1.0 la revoit.
export const VERSION_CONSENTEMENT = '2.0';
export async function accepterConsentement(patient_id) {
  const { error } = await supabase.from('consentements').insert({ patient_id, version: VERSION_CONSENTEMENT });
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
