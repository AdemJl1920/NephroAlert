// Echanges.jsx : ce qui entre et sort de Yaqadha côté médecin
// - Import des résultats du laboratoire (fichier CSV)
// - Rappels aux patients (message dans l'application ; SMS et e-mail simulés)
import { useState } from 'react';
import { dfgCkdEpi, prochainBilan } from './clinique';
import { jourLocal } from './donnees';
import { importerBilans, envoyerRappels } from './donnees';
import './echanges.css';

const date = d => new Date(d).toLocaleDateString('fr-FR');
// Pour comparer des noms sans se soucier des accents ni des majuscules
const simple = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// ================= 1. Import CSV du laboratoire =================

// Lit une date « 2026-11-20 » ou « 20/11/2026 » ; renvoie AAAA-MM-JJ ou null
function lireDate(texte) {
  const t = texte.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}
const lireNombre = texte => {
  const n = Number(String(texte ?? '').trim().replace(',', '.'));
  return texte != null && String(texte).trim() !== '' && Number.isFinite(n) ? n : null;
};

// Transforme le texte CSV en lignes vérifiées, prêtes à importer
function analyserCsv(texte, patients) {
  const lignes = texte.split(/\r?\n/).filter(l => l.trim());
  if (lignes.length < 2) return { erreur: 'Le fichier doit contenir une ligne d\'en-tête et au moins un résultat.' };
  const sep = lignes[0].includes(';') ? ';' : ',';
  const entetes = lignes[0].split(sep).map(simple);
  const col = nom => entetes.indexOf(nom);
  const manquantes = ['nom', 'date', 'creatinine', 'rac'].filter(c => col(c) < 0);
  if (manquantes.length) return { erreur: `Colonnes manquantes : ${manquantes.join(', ')}. Colonnes attendues : nom ; date ; creatinine ; rac ; hba1c (facultative).` };

  const existants = new Set(patients.flatMap(p => p.bilans.map(b => `${p.id}|${b.date_bilan}`)));
  return {
    lignes: lignes.slice(1).map((ligne, i) => {
      const v = ligne.split(sep);
      const nom = (v[col('nom')] ?? '').trim();
      const patient = patients.find(p => simple(p.nom) === simple(nom));
      const jour = lireDate(v[col('date')] ?? '');
      const creatinine = lireNombre(v[col('creatinine')]);
      const rac = lireNombre(v[col('rac')]);
      const hba1c = col('hba1c') >= 0 ? lireNombre(v[col('hba1c')]) : null;
      let probleme = null;
      if (!patient) probleme = 'Patient inconnu';
      else if (!jour) probleme = 'Date illisible';
      else if (creatinine == null || creatinine < 20 || creatinine > 1500) probleme = 'Créatinine invalide';
      else if (rac == null || rac < 0) probleme = 'RAC invalide';
      else if (existants.has(`${patient.id}|${jour}`)) probleme = 'Déjà enregistré';
      const dfg = patient && creatinine ? dfgCkdEpi(creatinine, patient.age, patient.sexe) : null;
      return { numero: i + 2, nom, patient, jour, creatinine, rac, hba1c, dfg, probleme };
    }),
  };
}

export function ImportLabo({ patients, rafraichir }) {
  const [resultat, setResultat] = useState(null);
  const [message, setMessage] = useState('');
  const valides = resultat?.lignes?.filter(l => !l.probleme) ?? [];

  function lireFichier(e) {
    const fichier = e.target.files?.[0];
    if (!fichier) return;
    setMessage('');
    fichier.text().then(texte => setResultat(analyserCsv(texte, patients)));
    e.target.value = '';
  }

  // Un fichier d'exemple avec les vrais noms des patients, pour essayer tout de suite
  function telechargerModele() {
    const exemples = patients.slice(0, 3).map(p => `${p.nom};${jourLocal()};${p.sexe === 'F' ? 70 : 90};25;${p.diabete ? '7,2' : ''}`);
    const csv = ['nom;date;creatinine;rac;hba1c', ...exemples].join('\n');
    const lien = document.createElement('a');
    lien.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    lien.download = 'modele-import-laboratoire.csv';
    lien.click();
    URL.revokeObjectURL(lien.href);
  }

  async function importer() {
    await importerBilans(valides.map(l => ({
      patient_id: l.patient.id, date_bilan: l.jour, creatinine: l.creatinine, dfg: l.dfg, rac: l.rac, hba1c: l.hba1c,
    })));
    setMessage(`${valides.length} bilan${valides.length > 1 ? 's' : ''} importé${valides.length > 1 ? 's' : ''}. Le DFG a été calculé et les règles ont été relancées.`);
    setResultat(null);
    await rafraichir();
  }

  return (
    <>
      <h1>Import du laboratoire</h1>
      <p className="resume">
        Chargez le fichier CSV envoyé par le laboratoire : une ligne par résultat. Yaqadha retrouve le patient,
        calcule le DFG (CKD-EPI 2021) et vous montre tout avant d'enregistrer.
      </p>

      <section className="carte-echange">
        <h2>Format attendu</h2>
        <pre className="exemple-csv">nom;date;creatinine;rac;hba1c{'\n'}Ali Ben Salah;2026-11-20;104;31;7,9</pre>
        <p className="note">Créatinine en µmol/L, RAC en mg/g, HbA1c en % (facultative). Séparateur « ; » ou « , ». Date AAAA-MM-JJ ou JJ/MM/AAAA.</p>
        <div className="actions">
          <label className="bouton-fichier plein">Choisir un fichier CSV<input type="file" accept=".csv,text/csv" onChange={lireFichier} /></label>
          <button onClick={telechargerModele}>Télécharger un modèle</button>
        </div>
        {message && <p className="succes">{message}</p>}
        {resultat?.erreur && <p className="erreur">{resultat.erreur}</p>}
      </section>

      {resultat?.lignes && (
        <section className="carte-echange">
          <h2>Vérification avant import</h2>
          <table className="tableau-import">
            <thead><tr><th>Ligne</th><th>Patient</th><th>Date</th><th>Créatinine</th><th>DFG calculé</th><th>RAC</th><th>HbA1c</th><th>État</th></tr></thead>
            <tbody>
              {resultat.lignes.map(l => (
                <tr key={l.numero} className={l.probleme ? 'rejet' : ''}>
                  <td>{l.numero}</td><td>{l.nom}</td><td>{l.jour ? date(l.jour) : '—'}</td>
                  <td>{l.creatinine ?? '—'}</td><td><b>{l.dfg ?? '—'}</b></td><td>{l.rac ?? '—'}</td><td>{l.hba1c ?? ''}</td>
                  <td>{l.probleme ?? 'Prêt'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="actions">
            <button className="plein" disabled={!valides.length} onClick={importer}>
              Importer {valides.length} bilan{valides.length > 1 ? 's' : ''}
            </button>
            <button onClick={() => setResultat(null)}>Annuler</button>
          </div>
        </section>
      )}
    </>
  );
}

// ================= 2. Rappels aux patients =================

const LIBELLES = {
  bilan_retard: 'Bilan en retard',
  bilan_bientot: 'Bilan à prévoir',
  tension: 'Tension trop haute',
  message: 'Message du médecin',
};
const TEXTE = {
  bilan_retard: d => `Votre bilan rénal est en retard (dernier bilan : ${d}). Merci de faire une prise de sang et une analyse d'urine.`,
  bilan_bientot: d => `Votre prochain bilan rénal est à faire avant le ${d}.`,
  tension: d => `Votre tension moyenne (${d}) est trop élevée. Prenez rendez-vous avec votre médecin.`,
};
const CANAUX = { application: 'Application', sms: 'SMS (simulé)', email: 'E-mail (simulé)' };

// Les rappels utiles aujourd'hui, sans répéter un même rappel envoyé il y a moins de 14 jours
function rappelsAEnvoyer(patients) {
  const recent = (p, type) => p.rappels.some(r => r.type === type && Date.now() - new Date(r.envoye_le) < 14 * 864e5);
  const liste = [];
  for (const p of patients) {
    const dernier = [...p.bilans].sort((a, b) => new Date(a.date_bilan) - new Date(b.date_bilan)).at(-1);
    const prochain = prochainBilan(dernier);
    const dans30Jours = prochain.date - Date.now() < 30 * 864e5;
    if (prochain.enRetard && !recent(p, 'bilan_retard')) liste.push({ patient: p, type: 'bilan_retard', detail: dernier ? date(dernier.date_bilan) : 'aucun' });
    else if (!prochain.enRetard && dans30Jours && !recent(p, 'bilan_bientot')) liste.push({ patient: p, type: 'bilan_bientot', detail: date(prochain.date) });
    const { faits } = p.analyse;
    if (p.analyse.alertes.some(a => a.type === 'hta_non_controlee') && !recent(p, 'tension')) {
      liste.push({ patient: p, type: 'tension', detail: `${faits.systoliqueMoyenne}/${faits.diastoliqueMoyenne}` });
    }
  }
  return liste.map(r => ({ ...r, cle: `${r.patient.id}-${r.type}` }));
}

export function Rappels({ patients, rafraichir }) {
  const suggestions = rappelsAEnvoyer(patients);
  const [choix, setChoix] = useState({}); // cle -> { coche, canal }
  const [message, setMessage] = useState('');
  const etat = r => choix[r.cle] ?? { coche: true, canal: r.patient.user_id ? 'application' : 'sms' };
  const changer = (r, modif) => setChoix({ ...choix, [r.cle]: { ...etat(r), ...modif } });
  const coches = suggestions.filter(r => etat(r).coche);

  async function envoyer() {
    await envoyerRappels(coches.map(r => ({ patient_id: r.patient.id, type: r.type, detail: r.detail, canal: etat(r).canal })));
    setMessage(`${coches.length} rappel${coches.length > 1 ? 's' : ''} envoyé${coches.length > 1 ? 's' : ''}.`);
    setChoix({});
    await rafraichir();
  }

  const envoyes = patients.flatMap(p => p.rappels.map(r => ({ ...r, patient: p })))
    .sort((a, b) => new Date(b.envoye_le) - new Date(a.envoye_le)).slice(0, 30);

  return (
    <>
      <h1>Rappels aux patients</h1>
      <p className="resume">
        Yaqadha prépare les rappels utiles : bilan en retard ou à prévoir (fréquence KDIGO), tension trop haute.
        Vous choisissez lesquels envoyer. Le patient les reçoit dans son application.
      </p>

      <section className="carte-echange">
        <h2>À envoyer <span className="compte-titre">{suggestions.length}</span></h2>
        {suggestions.length === 0 && <p className="vide">Aucun rappel à envoyer aujourd'hui.</p>}
        {suggestions.length > 0 && (
          <div className="liste-rappels">
            {suggestions.map(r => (
              <label key={r.cle} className={`rappel ${etat(r).coche ? '' : 'decoche'}`}>
                <input type="checkbox" checked={etat(r).coche} onChange={e => changer(r, { coche: e.target.checked })} />
                <span className="rappel-qui"><strong>{r.patient.nom}</strong><small>{LIBELLES[r.type]}</small></span>
                <span className="rappel-texte">{TEXTE[r.type](r.detail)}</span>
                <select value={etat(r).canal} onChange={e => changer(r, { canal: e.target.value })}>
                  {Object.entries(CANAUX).map(([cle, nom]) => <option key={cle} value={cle} disabled={cle === 'application' && !r.patient.user_id}>{nom}</option>)}
                </select>
              </label>
            ))}
          </div>
        )}
        {message && <p className="succes">{message}</p>}
        {suggestions.length > 0 && (
          <div className="actions">
            <button className="plein" disabled={!coches.length} onClick={envoyer}>Envoyer {coches.length} rappel{coches.length > 1 ? 's' : ''}</button>
          </div>
        )}
        <p className="note">« Application » : le message s'affiche en direct dans l'espace du patient. SMS et e-mail sont simulés dans ce prototype : un vrai envoi demanderait un fournisseur payant (Twilio, Bird…).</p>
      </section>

      <section className="carte-echange">
        <h2>Envoyés</h2>
        {envoyes.length === 0 && <p className="vide">Aucun rappel envoyé pour l'instant.</p>}
        {envoyes.length > 0 && (
          <table className="tableau-import">
            <thead><tr><th>Date</th><th>Patient</th><th>Rappel</th><th>Canal</th><th>Lu</th></tr></thead>
            <tbody>
              {envoyes.map(r => (
                <tr key={r.id}>
                  <td>{new Date(r.envoye_le).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</td>
                  <td>{r.patient.nom}</td><td>{LIBELLES[r.type]}</td><td>{CANAUX[r.canal]}</td>
                  <td>{r.lu_le ? `Lu le ${date(r.lu_le)}` : r.canal === 'application' ? 'Pas encore' : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
