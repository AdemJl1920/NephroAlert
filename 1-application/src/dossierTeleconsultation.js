// dossierTeleconsultation.js : le dossier de chaque téléconsultation (table « teleconsultations », SQL 12)
// Traçabilité exigée par le cours et la loi tunisienne : pré-acte, acte, post-acte
import { supabase } from './supabase';

export const VERSION_CONSENTEMENT = 'teleconsultation-1.0';

// Les critères d'exclusion du cours (pré-acte) : le médecin coche chacun avant d'ouvrir la séance
export const CRITERES_ELIGIBILITE = [
  ['examen_prealable', 'Patient déjà examiné en présentiel (arrêté du 13 juin 2024), sauf dérogation'],
  ['pas_urgence', 'Pas d’urgence vitale (sinon : SAMU 190)'],
  ['pas_examen_physique', 'Pas de palpation, d’auscultation ni de geste technique nécessaire'],
  ['patient_apte', 'Patient apte : pas de trouble cognitif, d’intoxication ni de barrière de langue'],
  ['materiel', 'Patient équipé (caméra, micro, connexion) ou aidé par une personne de confiance'],
];

export async function lireDossier(rdvId) {
  const { data, error } = await supabase.from('teleconsultations').select('*').eq('rdv_id', rdvId).maybeSingle();
  if (error) throw error;
  return data; // null tant que personne n'a commencé le pré-acte
}

// Le dossier se met à jour en direct chez les deux (consentement, compte-rendu…)
export function suivreDossier(rdvId, quandChange) {
  const canal = supabase.channel(`dossier-${rdvId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'teleconsultations', filter: `rdv_id=eq.${rdvId}` },
      ({ new: ligne }) => quandChange(ligne))
    .subscribe();
  return () => supabase.removeChannel(canal);
}

// ---------- Côté médecin ----------
// Ce qu'il faut savoir avant de valider : le patient, son rendez-vous, et s'il s'agit d'une première
// consultation ou d'un suivi (règle des 6 mois du cours)
export async function contexteMedecin(rdvId) {
  const { data: { user } } = await supabase.auth.getUser();
  const { data: rdv, error } = await supabase.from('rendez_vous').select('*').eq('id', rdvId).single();
  if (error) throw error;
  const [{ data: patient }, { data: medecin }, { data: anciens }] = await Promise.all([
    supabase.from('patients').select('id, nom, age, sexe').eq('id', rdv.patient_id).single(),
    supabase.from('medecins').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('rendez_vous').select('date_rdv').eq('patient_id', rdv.patient_id).eq('statut', 'confirme')
      .neq('id', rdvId).lt('date_rdv', rdv.date_rdv),
  ]);
  const sixMois = new Date(rdv.date_rdv); sixMois.setMonth(sixMois.getMonth() - 6);
  const suivi = (anciens || []).some(a => new Date(a.date_rdv) >= sixMois);
  return { user, rdv, patient, medecin, typeConsultation: suivi ? 'suivi' : 'premiere' };
}

export async function validerEligibilite(ctx, cases) {
  const { error } = await supabase.from('teleconsultations').upsert({
    rdv_id: ctx.rdv.id, patient_id: ctx.rdv.patient_id,
    medecin_user_id: ctx.user.id, medecin_nom: ctx.medecin?.nom || null,
    medecin_numero: ctx.medecin?.numero_inscription || null,
    type_consultation: ctx.typeConsultation, eligibilite: cases, eligibilite_le: new Date().toISOString(),
  }, { onConflict: 'rdv_id' });
  if (error) throw error;
}

export async function majDossierMedecin(rdvId, champs) {
  const { error } = await supabase.from('teleconsultations').update(champs).eq('rdv_id', rdvId);
  if (error) throw error;
}

// ---------- Côté patient (fonctions SQL : il n'écrit que ces champs-là) ----------
export async function consentir(rdvId, lieu, contact) {
  const { error } = await supabase.rpc('tc_consentir', { p_rdv: rdvId, p_lieu: lieu, p_contact: contact, p_version: VERSION_CONSENTEMENT });
  if (error) throw error;
}

export async function evaluer(rdvId, note, qualite, commentaire) {
  const { error } = await supabase.rpc('tc_evaluer', { p_rdv: rdvId, p_note: note, p_qualite: qualite, p_commentaire: commentaire });
  if (error) throw error;
}
