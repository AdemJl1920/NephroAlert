// ReseauMedecin.jsx : le réseau de soins, côté médecin généraliste (lot D)
// - OrdonnanceElectronique : rédiger, contrôler (néphrotoxiques), signer et envoyer à la pharmacie
// - AvisNephrologue : demander l'avis d'un néphrologue (télé-expertise) et lire sa réponse
import { useEffect, useState } from 'react';
import { chargerPharmacies, signerOrdonnance, demanderAvis } from './donnees';
import { verifierOrdonnance, estAins, LIBELLE_NIVEAU } from './nephrotoxicite';
import { Icone } from './Icones';

const date = d => new Date(d).toLocaleDateString('fr-FR');
const STATUT = { envoyee: ['Envoyée', 'ambre'], delivree: ['Délivrée', 'teal'], refusee: ['Refusée', 'gris'] };
const ligneVide = () => ({ medicament: '', posologie: '', duree_jours: 30 });

// La liste des avertissements, partagée avec l'espace pharmacie
export function Avertissements({ liste }) {
  if (!liste.length) return <p className="controle-ok"><Icone nom="coche" taille={16} /> Aucun médicament néphrotoxique repéré.</p>;
  return (
    <ul className="avertissements">
      {liste.map((a, i) => (
        <li key={i} className={a.niveau}>
          <b>{LIBELLE_NIVEAU[a.niveau]}</b> <span>{a.medicament !== 'Association' && <em>{a.medicament} : </em>}{a.message}</span>
        </li>
      ))}
    </ul>
  );
}

export function OrdonnanceElectronique({ patient, rafraichir }) {
  const [pharmacies, setPharmacies] = useState(null);
  const [pharmacie, setPharmacie] = useState(patient.pharmacie_id ?? '');
  const [lignes, setLignes] = useState([ligneVide()]);
  const [vu, setVu] = useState(false);          // le médecin a lu les avertissements
  const [etat, setEtat] = useState({ envoi: false, info: '', erreur: '' });
  useEffect(() => { chargerPharmacies().then(setPharmacies).catch(() => setPharmacies([])); }, []);

  const dfg = patient.analyse.faits.dfg ?? null;
  const medicaments = lignes.map(l => l.medicament.trim()).filter(Boolean);
  const avertissements = verifierOrdonnance(medicaments, dfg, patient.prescriptions.map(p => p.medicament));
  // Ce qui manque avant de pouvoir signer (affiché sous le bouton, au lieu d'un bouton qui ne fait rien)
  const manque = [
    !pharmacie && 'choisir la pharmacie',
    medicaments.length === 0 && 'écrire au moins un médicament',
    lignes.some(l => l.medicament.trim() && !l.posologie.trim()) && 'écrire la posologie de chaque médicament',
    avertissements.length > 0 && !vu && 'cocher « J\'ai lu les avertissements »',
  ].filter(Boolean);
  const complete = manque.length === 0;

  const changer = (i, champ, valeur) => { setLignes(lignes.map((l, j) => j === i ? { ...l, [champ]: valeur } : l)); setVu(false); };

  async function signer(e) {
    e.preventDefault();
    setEtat({ envoi: true, info: '', erreur: '' });
    try {
      await signerOrdonnance(patient, {
        pharmacie_id: pharmacie, dfg,
        lignes: lignes.filter(l => l.medicament.trim()).map(l => ({ ...l, medicament: l.medicament.trim(), posologie: l.posologie.trim(), est_ains: estAins(l.medicament) })),
        alertes: avertissements.map(a => `${LIBELLE_NIVEAU[a.niveau]} : ${a.message}`),
      });
      setLignes([ligneVide()]); setVu(false);
      setEtat({ envoi: false, info: 'Ordonnance signée et envoyée à la pharmacie.', erreur: '' });
      await rafraichir();
    } catch (err) { setEtat({ envoi: false, info: '', erreur: err.message }); }
  }

  if (pharmacies && !pharmacies.length) return null; // fichier 10 pas encore exécuté

  return (
    <section className="ordonnance">
      <h2>Ordonnance électronique</h2>
      <form onSubmit={signer}>
        <label className={`champ ${!pharmacie && medicaments.length ? 'a-remplir' : ''}`}>Pharmacie{!patient.pharmacie_id && <small> (le patient n'en a pas encore choisi)</small>}
          <select value={pharmacie} onChange={e => setPharmacie(e.target.value)} required>
            <option value="" disabled>Choisir la pharmacie…</option>
            {pharmacies?.map(p => <option key={p.id} value={p.id}>{p.nom}{p.id === patient.pharmacie_id ? ' (choisie par le patient)' : ''}</option>)}
          </select>
        </label>
        <div className="lignes-ordonnance">
          {lignes.map((l, i) => (
            <div key={i} className="ligne-ordonnance">
              <input value={l.medicament} onChange={e => changer(i, 'medicament', e.target.value)} placeholder="Médicament et dosage" aria-label="Médicament" />
              <input value={l.posologie} onChange={e => changer(i, 'posologie', e.target.value)} placeholder="Posologie (ex. 1 cp matin et soir)" aria-label="Posologie" />
              <input type="number" min={1} max={365} value={l.duree_jours} onChange={e => changer(i, 'duree_jours', e.target.value)} aria-label="Durée en jours" />
              <span className="unite">j</span>
              {lignes.length > 1 && <button type="button" className="retirer" onClick={() => setLignes(lignes.filter((_, j) => j !== i))} aria-label="Retirer la ligne">×</button>}
            </div>
          ))}
          <button type="button" className="ajouter" onClick={() => setLignes([...lignes, ligneVide()])}>+ Ajouter un médicament</button>
        </div>

        <div className="controle">
          <small>Contrôle rénal · DFG {dfg != null ? <b>{dfg}</b> : 'inconnu'}</small>
          {medicaments.length > 0 && <Avertissements liste={avertissements} />}
          {avertissements.length > 0 && (
            <label className="case"><input type="checkbox" checked={vu} onChange={e => setVu(e.target.checked)} /> <span>J'ai lu les avertissements et je maintiens la prescription</span></label>
          )}
        </div>
        <div className="actions">
          <small>Liste de contrôle à valider par un médecin (nephrotoxiques.json)</small>
          <button className="plein" disabled={!complete || etat.envoi}>{etat.envoi ? 'Envoi…' : 'Signer et envoyer'}</button>
        </div>
        {!complete && medicaments.length > 0 && <p className="manque">Pour signer : {manque.join(', ')}.</p>}
      </form>
      {etat.info && <p className="succes">{etat.info}</p>}
      {etat.erreur && <p className="erreur">{etat.erreur}</p>}

      {patient.ordonnances.length > 0 && (
        <ul className="historique-ordonnances">
          {patient.ordonnances.slice(0, 4).map(o => (
            <li key={o.id}>
              <span>{date(o.cree_le)} · {o.ordonnance_lignes.map(l => l.medicament).join(', ')}</span>
              <i className={`pastille-statut ${STATUT[o.statut][1]}`}>{STATUT[o.statut][0]}</i>
              {o.motif_refus && <small className="note-medecin">Pharmacie : {o.motif_refus}</small>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function AvisNephrologue({ patient, rafraichir }) {
  const [question, setQuestion] = useState('');
  const [etat, setEtat] = useState({ envoi: false, erreur: '' });
  async function envoyer(e) {
    e.preventDefault();
    setEtat({ envoi: true, erreur: '' });
    try { await demanderAvis(patient.id, question.trim()); setQuestion(''); await rafraichir(); setEtat({ envoi: false, erreur: '' }); }
    catch (err) { setEtat({ envoi: false, erreur: err.message }); }
  }
  return (
    <section className="avis-nephro">
      <h2>Avis du néphrologue</h2>
      <ul className="fil">
        {patient.avis.map(a => (
          <li key={a.id} className="avis">
            <div className="bulle moi"><span>{a.question}</span><small>Vous · {date(a.demande_le)}</small></div>
            {a.reponse
              ? <div className="bulle medecin"><span>{a.reponse}</span><small>Néphrologue · {date(a.repondu_le)}</small></div>
              : <i className="pastille-statut ambre">En attente de réponse</i>}
          </li>
        ))}
      </ul>
      <form onSubmit={envoyer}>
        <textarea rows={3} maxLength={1000} value={question} onChange={e => setQuestion(e.target.value)}
          placeholder="Votre question (le néphrologue voit le dossier : bilans, tension, traitements)…" />
        <div className="actions">
          <small>Le néphrologue ne voit que les patients pour lesquels vous demandez un avis.</small>
          <button className="plein" disabled={!question.trim() || etat.envoi}>Demander un avis</button>
        </div>
      </form>
      {etat.erreur && <p className="erreur">{etat.erreur}</p>}
    </section>
  );
}
