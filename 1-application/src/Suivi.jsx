// Suivi.jsx : la carte « Suivi à domicile » de la fiche patient (lot B, côté médecin)
// Le médecin y voit ce que le patient renseigne chez lui (prises, questionnaire, glycémie, poids)
// et règle les cibles propres à ce patient (tension, glycémie).
import { useState } from 'react';
import { enregistrerSeuils } from './donnees';
import { SYMPTOMES } from './moteur';
import SEUILS_DEFAUT from './seuilsDefaut.json';

const virgule = n => String(n).replace('.', ',');
const date = d => new Date(d).toLocaleDateString('fr-FR');

export function SuiviDomicile({ patient, rafraichir }) {
  const seuils = { ...SEUILS_DEFAUT, ...(patient.seuils ?? {}) };
  const [sys, setSys] = useState(seuils.systolique_max);
  const [dia, setDia] = useState(seuils.diastolique_max);
  const [gly, setGly] = useState(virgule(seuils.glycemie_max));
  const [etat, setEtat] = useState(''); // '', 'envoi', 'ok', ou un message d'erreur

  // Observance des 7 derniers jours, médicament par médicament
  const semaine = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const observance = patient.prescriptions.map(pr => {
    const notees = patient.prises.filter(p => p.prescription_id === pr.id && new Date(p.jour) >= semaine);
    const prises = notees.filter(p => p.statut === 'pris').length;
    return { nom: pr.medicament, notees: notees.length, prises, taux: notees.length ? Math.round((prises / notees.length) * 100) : null };
  });
  const questionnaire = patient.questionnaires[0];
  const derniere = champ => [...patient.mesures].filter(m => m[champ] != null).sort((a, b) => new Date(b.date_mesure) - new Date(a.date_mesure))[0];
  const glycemie = derniere('glycemie'), poids = derniere('poids');

  async function enregistrer(e) {
    e.preventDefault();
    setEtat('envoi');
    try {
      await enregistrerSeuils(patient.id, { systolique_max: Number(sys), diastolique_max: Number(dia), glycemie_max: Number(String(gly).replace(',', '.')) });
      await rafraichir();
      setEtat('ok');
    } catch (err) { setEtat(err.message); }
  }

  return (
    <section className="suivi-domicile">
      <h2>Suivi à domicile</h2>

      <h3>Observance des médicaments (7 jours)</h3>
      {observance.length === 0 && <p className="vide">Aucun traitement enregistré.</p>}
      <ul className="observance">
        {observance.map(o => (
          <li key={o.nom}>
            <span>{o.nom}</span>
            <span className="bp-piste"><span className={o.taux == null ? 'gris' : o.taux < 80 ? 'eleve' : 'faible'} style={{ width: `${o.taux ?? 0}%` }} /></span>
            <b>{o.taux == null ? '—' : `${o.taux} %`}</b>
            <small>{o.notees ? `${o.prises}/${o.notees} prises notées` : 'rien de noté'}</small>
          </li>
        ))}
      </ul>

      <h3>Dernier questionnaire de symptômes</h3>
      {!questionnaire && <p className="vide">Le patient n'a pas encore répondu.</p>}
      {questionnaire && (
        <>
          <small>Rempli le {date(questionnaire.rempli_le)} · {patient.questionnaires.length} questionnaire{patient.questionnaires.length > 1 ? 's' : ''} au total</small>
          <ul className="symptomes">
            {Object.entries(SYMPTOMES).map(([cle, mot]) => (
              <li key={cle} className={questionnaire[cle] ? 'oui' : ''}>{questionnaire[cle] ? 'Oui' : 'Non'} · {mot}</li>
            ))}
          </ul>
        </>
      )}

      <h3>Autres mesures du patient</h3>
      <p className="autres-mesures">
        <span>Glycémie à jeun : <b>{glycemie ? `${virgule(glycemie.glycemie)} g/L` : '—'}</b>{glycemie && <small> le {date(glycemie.date_mesure)}</small>}</span>
        <span>Poids : <b>{poids ? `${virgule(poids.poids)} kg` : '—'}</b>{poids && <small> le {date(poids.date_mesure)}</small>}</span>
      </p>

      <h3>Cibles de ce patient</h3>
      <form className="form-seuils" onSubmit={enregistrer}>
        <label>Tension max<input type="number" min="100" max="180" value={sys} onChange={e => { setSys(e.target.value); setEtat(''); }} required /></label>
        <span className="barre-oblique">/</span>
        <label>&nbsp;<input type="number" min="60" max="110" value={dia} onChange={e => { setDia(e.target.value); setEtat(''); }} required /></label>
        <label>Glycémie max (g/L)<input type="text" inputMode="decimal" pattern="[0-9]+([.,][0-9]+)?" value={gly} onChange={e => { setGly(e.target.value); setEtat(''); }} required /></label>
        <button className="plein" disabled={etat === 'envoi'}>Enregistrer</button>
      </form>
      <small className="note">
        {patient.seuils ? `Cibles réglées le ${date(patient.seuils.modifie_le)}.` : 'Valeurs par défaut (135/85, 1,26 g/L).'}{' '}
        Elles changent les alertes du médecin et l'objectif affiché au patient.
      </small>
      {etat === 'ok' && <p className="succes">Cibles enregistrées.</p>}
      {etat && !['ok', 'envoi'].includes(etat) && <p className="erreur">{etat}</p>}
    </section>
  );
}
