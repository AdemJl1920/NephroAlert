// EchangesMedecin.jsx : les échanges côté médecin (lot C)
// - ConversationMedecin : dans la fiche, le fil avec le patient (remplace la carte « Message au patient »)
// - Demandes : l'onglet « Rendez-vous et demandes » (rendez-vous à confirmer, renouvellements, messages non lus, agenda)
import { useEffect, useState } from 'react';
import { envoyerRappels, marquerMessagesLus, confirmerRendezVous, annulerRendezVous, deciderRenouvellement } from './donnees';
import { Avatar } from './Coquille';
import { Icone } from './Icones';
import { FenetreVideo, TEXTES_VIDEO_MEDECIN } from './FenetreVideo';

const dateHeure = d => new Date(d).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const TYPE = { cabinet: 'Au cabinet', video: 'En vidéo' };
const AVERTISSEMENT = 'Démo : la vidéo passe directement entre les deux appareils (WebRTC chiffré), sans serveur vidéo tiers.';
const aVenir = r => r.statut === 'confirme' && new Date(r.date_rdv) > new Date(Date.now() - 60 * 60 * 1000);

// Le nombre d'éléments qui attendent le médecin (pour la pastille du menu)
export const aTraiter = p =>
  p.rendezVous.filter(r => r.statut === 'demande').length
  + p.renouvellements.filter(d => d.statut === 'en_attente').length
  + p.messages.filter(m => !m.lu_le).length;

// Une action qui montre son erreur au lieu d'échouer en silence
function useAction(rafraichir) {
  const [etat, setEtat] = useState({ enCours: false, erreur: '' });
  async function faire(action) {
    setEtat({ enCours: true, erreur: '' });
    try { await action(); await rafraichir(); setEtat({ enCours: false, erreur: '' }); }
    catch (e) { setEtat({ enCours: false, erreur: e.message }); }
  }
  return { ...etat, faire };
}

// ---------- La conversation, dans la fiche patient ----------
export function ConversationMedecin({ patient, rafraichir }) {
  const [texte, setTexte] = useState('');
  const action = useAction(rafraichir);
  const canal = patient.user_id ? 'application' : 'sms';
  // Ouvrir la fiche = lire les messages du patient
  const nonLus = patient.messages.filter(m => !m.lu_le).map(m => m.id);
  useEffect(() => {
    if (nonLus.length) marquerMessagesLus(nonLus).then(rafraichir).catch(() => { /* la table 09 manque : rien à marquer */ });
  }, [nonLus.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  const fil = [
    ...patient.rappels.filter(r => r.type === 'message').map(r => ({ id: r.id, de: 'medecin', texte: r.detail, le: r.envoye_le, info: r.lu_le ? 'Lu' : r.canal === 'sms' ? 'SMS (simulé)' : 'Pas encore lu' })),
    ...patient.messages.map(m => ({ id: m.id, de: 'patient', texte: m.texte, le: m.envoye_le })),
  ].sort((a, b) => new Date(a.le) - new Date(b.le)).slice(-6);

  function envoyer(e) {
    e.preventDefault();
    action.faire(async () => {
      await envoyerRappels([{ patient_id: patient.id, type: 'message', detail: texte.trim(), canal }]);
      setTexte('');
    });
  }

  return (
    <section className="message-patient conversation">
      <h2>Conversation</h2>
      {fil.length === 0 && <p className="vide">Aucun échange avec ce patient.</p>}
      <ul className="fil">
        {fil.map(m => (
          <li key={m.id} className={`bulle ${m.de === 'medecin' ? 'moi' : 'medecin'}`}>
            <span>{m.texte}</span>
            <small>{m.de === 'patient' ? patient.nom.split(' ')[0] : 'Vous'} · {dateHeure(m.le)}{m.info && ` · ${m.info}`}</small>
          </li>
        ))}
      </ul>
      <form onSubmit={envoyer}>
        <textarea rows={3} maxLength={600} placeholder={`Répondre à ${patient.nom.split(' ')[0]}…`} value={texte} onChange={e => setTexte(e.target.value)} />
        <div className="actions">
          <small>{canal === 'application' ? 'Reçu en direct dans son application' : 'Pas de compte : envoi par SMS (simulé)'} · {texte.length}/600</small>
          <button className="plein" disabled={!texte.trim() || action.enCours}>{action.enCours ? 'Envoi…' : 'Envoyer'}</button>
        </div>
      </form>
      {action.erreur && <p className="erreur">{action.erreur}</p>}
    </section>
  );
}

// ---------- Une demande de rendez-vous : choisir l'un des deux créneaux, ou refuser ----------
function DemandeRdv({ r, patient, rafraichir, ouvrir }) {
  const [note, setNote] = useState('');
  const action = useAction(rafraichir);
  return (
    <li className="demande">
      <div className="demande-tete">
        {ouvrir ? <button className="lien-patient" onClick={() => ouvrir(patient.id)}><Avatar nom={patient.nom} rond /> {patient.nom}</button> : null}
        <i className={`pastille-statut ${r.type === 'video' ? 'violet' : 'teal'}`}>{TYPE[r.type]}</i>
      </div>
      <strong>{r.motif}</strong>
      <input value={note} onChange={e => setNote(e.target.value)} maxLength={300} placeholder="Un mot pour le patient (facultatif)" />
      <div className="actions">
        {[r.creneau_1, r.creneau_2].map(c => (
          <button key={c} className="plein" disabled={action.enCours || new Date(c) < new Date()}
            title={new Date(c) < new Date() ? 'Créneau déjà passé' : ''}
            onClick={() => action.faire(() => confirmerRendezVous(r, c, note.trim()))}>
            <Icone nom="coche" taille={16} /> {dateHeure(c)}
          </button>
        ))}
        <button disabled={action.enCours} onClick={() => action.faire(() => annulerRendezVous(r.id, note.trim()))}>Refuser</button>
      </div>
      {r.type === 'video' && <small className="note">La salle vidéo sera ouverte dans Yaqadha à la confirmation. {AVERTISSEMENT}</small>}
      {action.erreur && <p className="erreur">{action.erreur}</p>}
    </li>
  );
}

// ---------- Une demande de renouvellement : accepter (nouvelle date de prescription) ou refuser ----------
function DemandeRenouv({ d, patient, rafraichir, ouvrir }) {
  const [reponse, setReponse] = useState('');
  const action = useAction(rafraichir);
  const pr = patient.prescriptions.find(x => x.id === d.prescription_id);
  return (
    <li className="demande">
      <div className="demande-tete">
        {ouvrir ? <button className="lien-patient" onClick={() => ouvrir(patient.id)}><Avatar nom={patient.nom} rond /> {patient.nom}</button> : null}
        <small>{dateHeure(d.cree_le)}</small>
      </div>
      <strong>{pr?.medicament ?? 'Traitement supprimé'}</strong>
      {pr?.est_ains && <p className="erreur">Anti-inflammatoire (AINS) : néphrotoxique, à réévaluer avant de renouveler.</p>}
      {pr?.date_prescription && <small>Prescrit le {new Date(pr.date_prescription).toLocaleDateString('fr-FR')}</small>}
      <input value={reponse} onChange={e => setReponse(e.target.value)} maxLength={300} placeholder="Réponse au patient (facultatif)" />
      <div className="actions">
        <button className="plein" disabled={action.enCours || !pr} onClick={() => action.faire(() => deciderRenouvellement(d, 'acceptee', reponse.trim()))}>Renouveler</button>
        <button disabled={action.enCours} onClick={() => action.faire(() => deciderRenouvellement(d, 'refusee', reponse.trim()))}>Refuser</button>
      </div>
      {action.erreur && <p className="erreur">{action.erreur}</p>}
    </li>
  );
}

// ---------- Dans la fiche : les demandes en cours de ce patient ----------
export function DemandesPatient({ patient, rafraichir }) {
  const rdv = patient.rendezVous.filter(r => r.statut === 'demande');
  const renouv = patient.renouvellements.filter(d => d.statut === 'en_attente');
  const prochain = patient.rendezVous.filter(aVenir).sort((a, b) => new Date(a.date_rdv) - new Date(b.date_rdv))[0];
  const [video, setVideo] = useState(null); // le rendez-vous dont la fenêtre vidéo est ouverte
  if (!rdv.length && !renouv.length && !prochain) return null;
  return (
    <section className="demandes-patient">
      <h2>Demandes du patient</h2>
      {prochain && (
        <p className="rdv-confirme"><Icone nom="calendrier" taille={16} /> Rendez-vous {TYPE[prochain.type].toLowerCase()} le <b>{dateHeure(prochain.date_rdv)}</b>
          {prochain.lien_video && <> · <button className="lien-patient" onClick={() => setVideo(prochain)}>Ouvrir la vidéo</button></>}</p>
      )}
      {video && <FenetreVideo rdvId={video.id} role="medecin" titre={patient.nom} t={TEXTES_VIDEO_MEDECIN} onFermer={() => setVideo(null)} />}
      <ul className="demandes">
        {rdv.map(r => <DemandeRdv key={r.id} r={r} patient={patient} rafraichir={rafraichir} />)}
        {renouv.map(d => <DemandeRenouv key={d.id} d={d} patient={patient} rafraichir={rafraichir} />)}
      </ul>
    </section>
  );
}

// ---------- L'onglet « Rendez-vous et demandes » ----------
export function Demandes({ patients, rafraichir, ouvrir }) {
  const rdv = patients.flatMap(p => p.rendezVous.filter(r => r.statut === 'demande').map(r => ({ r, p })));
  const renouv = patients.flatMap(p => p.renouvellements.filter(d => d.statut === 'en_attente').map(d => ({ d, p })));
  const messages = patients.filter(p => p.messages.some(m => !m.lu_le));
  const agenda = patients.flatMap(p => p.rendezVous.filter(aVenir).map(r => ({ r, p })))
    .sort((a, b) => new Date(a.r.date_rdv) - new Date(b.r.date_rdv));
  const [video, setVideo] = useState(null); // { r, p } : la consultation vidéo ouverte

  return (
    <div className="page-demandes">
      <section>
        <h2><Icone nom="calendrier" /> Rendez-vous à confirmer <i className="pastille-statut ambre">{rdv.length}</i></h2>
        {rdv.length === 0 && <p className="vide">Aucune demande de rendez-vous.</p>}
        <ul className="demandes">{rdv.map(({ r, p }) => <DemandeRdv key={r.id} r={r} patient={p} rafraichir={rafraichir} ouvrir={ouvrir} />)}</ul>
      </section>
      <section>
        <h2><Icone nom="pilule" /> Renouvellements <i className="pastille-statut ambre">{renouv.length}</i></h2>
        {renouv.length === 0 && <p className="vide">Aucune demande de renouvellement.</p>}
        <ul className="demandes">{renouv.map(({ d, p }) => <DemandeRenouv key={d.id} d={d} patient={p} rafraichir={rafraichir} ouvrir={ouvrir} />)}</ul>
      </section>
      <section>
        <h2><Icone nom="message" /> Messages non lus <i className="pastille-statut violet">{messages.length}</i></h2>
        {messages.length === 0 && <p className="vide">Aucun nouveau message.</p>}
        <ul className="demandes">
          {messages.map(p => {
            const dernier = p.messages.find(m => !m.lu_le);
            return (
              <li key={p.id} className="demande">
                <div className="demande-tete">
                  <button className="lien-patient" onClick={() => ouvrir(p.id)}><Avatar nom={p.nom} rond /> {p.nom}</button>
                  <small>{dateHeure(dernier.envoye_le)}</small>
                </div>
                <p>« {dernier.texte} »</p>
                <button onClick={() => ouvrir(p.id)}>Ouvrir et répondre</button>
              </li>
            );
          })}
        </ul>
      </section>
      <section>
        <h2><Icone nom="horloge" /> Agenda</h2>
        {agenda.length === 0 && <p className="vide">Aucun rendez-vous confirmé à venir.</p>}
        <ul className="agenda">
          {agenda.map(({ r, p }) => (
            <li key={r.id}>
              <b>{dateHeure(r.date_rdv)}</b>
              <button className="lien-patient" onClick={() => ouvrir(p.id)}>{p.nom}</button>
              <span>{r.motif}</span>
              {r.lien_video ? <button className="plein" onClick={() => setVideo({ r, p })}><Icone nom="telephone" taille={16} /> Vidéo</button> : <i className="pastille-statut teal">Cabinet</i>}
            </li>
          ))}
        </ul>
        {agenda.some(({ r }) => r.lien_video) && <small className="note">{AVERTISSEMENT}</small>}
      </section>
      {video && <FenetreVideo rdvId={video.r.id} role="medecin" titre={video.p.nom} t={TEXTES_VIDEO_MEDECIN} onFermer={() => setVideo(null)} />}
    </div>
  );
}
