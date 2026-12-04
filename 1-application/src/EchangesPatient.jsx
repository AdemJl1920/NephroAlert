// EchangesPatient.jsx : les échanges du patient avec son médecin (lot C)
// - Conversation : les messages du médecin (table rappels) et les réponses du patient (table messages)
// - Rendez-vous : le patient DEMANDE avec deux créneaux, le médecin CONFIRME
// - Renouvellement : le patient demande à renouveler un traitement
import { useState } from 'react';
import { marquerLus, envoyerMessage, demanderRendezVous, annulerRendezVous, demanderRenouvellement, tableAbsente } from './donnees';
import { Icone } from './Icones';
import { FenetreVideo, TEXTES_VIDEO_PATIENT, CompteRenduVideo } from './FenetreVideo';

// Un envoi vers la base qui affiche son erreur au lieu d'échouer en silence
export function useEnvoi(t) {
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);
  async function essayer(action) {
    setErreur(''); setEnCours(true);
    try { await action(); return true; }
    catch (e) { console.error(e); setErreur(tableAbsente(e) ? t.erreurTable : t.erreurEnvoi); return false; }
    finally { setEnCours(false); }
  }
  return { erreur, enCours, essayer };
}

const dateHeure = (d, t) => new Date(d).toLocaleString(t.locale, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

// ---------- La conversation avec le médecin ----------
export function Conversation({ t, moi, rafraichir }) {
  const [texte, setTexte] = useState('');
  const envoi = useEnvoi(t);
  const nonLus = moi.rappels.filter(r => !r.lu_le);
  // Un seul fil, du plus ancien au plus récent : médecin à gauche, patient à droite
  const fil = [
    ...moi.rappels.map(r => ({ id: r.id, de: 'medecin', texte: t.rappel[r.type](r.detail), le: r.envoye_le, nouveau: !r.lu_le })),
    ...moi.messages.map(m => ({ id: m.id, de: 'moi', texte: m.texte, le: m.envoye_le, lu: !!m.lu_le })),
  ].sort((a, b) => new Date(a.le) - new Date(b.le));

  function envoyer(e) {
    e.preventDefault();
    envoi.essayer(async () => {
      await envoyerMessage(moi.id, texte.trim());
      if (nonLus.length) await marquerLus(nonLus.map(r => r.id)); // répondre = avoir lu
      setTexte('');
      await rafraichir();
    });
  }

  return (
    <div className="page-patient etroite">
      <section className="carte-patient conversation">
        {fil.length === 0 && <p className="vide">{t.aucunMessage}</p>}
        <ul className="fil">
          {fil.map(m => (
            <li key={m.id} className={`bulle ${m.de}`}>
              {m.nouveau && <em>{t.nouveau}</em>}
              <span>{m.texte}</span>
              <small>{dateHeure(m.le, t)}{m.de === 'moi' && ` · ${m.lu ? t.luParMedecin : t.envoye}`}</small>
            </li>
          ))}
        </ul>
        {nonLus.length > 0 && (
          <button onClick={() => envoi.essayer(async () => { await marquerLus(nonLus.map(r => r.id)); await rafraichir(); })}>{t.lu}</button>
        )}
        <form className="repondre" onSubmit={envoyer}>
          <textarea rows={3} maxLength={600} value={texte} onChange={e => setTexte(e.target.value)} placeholder={t.ecrireMedecin} />
          <div className="actions">
            <small>{t.reponseDelai} · {texte.length}/600</small>
            <button className="plein" disabled={!texte.trim() || envoi.enCours}><Icone nom="envoyer" taille={16} /> {t.envoyer}</button>
          </div>
        </form>
        {envoi.erreur && <p className="erreur" role="alert">{envoi.erreur}</p>}
        <small className="note">{t.urgence}</small>
      </section>
    </div>
  );
}

// ---------- Les rendez-vous ----------
// datetime-local attend « AAAA-MM-JJTHH:MM » à l'heure locale
const local = d => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 16); };

export function etatRdv(r) {
  if (r.statut === 'annule') return 'annule';
  if (r.statut === 'demande') return 'demande';
  return new Date(r.date_rdv) < new Date(Date.now() - 60 * 60 * 1000) ? 'passe' : 'confirme'; // passé 1 h après l'heure
}
export const prochainRdv = moi => moi.rendezVous
  .filter(r => etatRdv(r) === 'confirme').sort((a, b) => new Date(a.date_rdv) - new Date(b.date_rdv))[0];

export function RendezVous({ t, moi, rafraichir }) {
  const [motif, setMotif] = useState('');
  const [type, setType] = useState('cabinet');
  const [c1, setC1] = useState('');
  const [c2, setC2] = useState('');
  const [erreurForm, setErreurForm] = useState('');
  const [video, setVideo] = useState(null); // le rendez-vous dont la fenêtre vidéo est ouverte
  const tv = TEXTES_VIDEO_PATIENT[t.locale?.startsWith('ar') ? 'ar' : 'fr'];
  const envoi = useEnvoi(t);
  const maintenant = local(new Date());
  const COULEUR = { demande: 'ambre', confirme: 'teal', passe: 'gris', annule: 'gris' };

  function demander(e) {
    e.preventDefault();
    if (c1 === c2) { setErreurForm(t.creneauxDifferents); return; }
    if (new Date(c1) <= new Date() || new Date(c2) <= new Date()) { setErreurForm(t.creneauxFuturs); return; }
    setErreurForm('');
    envoi.essayer(async () => {
      await demanderRendezVous(moi.id, { motif: motif.trim(), type, creneau_1: new Date(c1).toISOString(), creneau_2: new Date(c2).toISOString() });
      setMotif(''); setC1(''); setC2('');
      await rafraichir();
    });
  }

  return (
    <div className="grille-patient">
      <section className="carte-patient">
        <h2><Icone nom="calendrier" /> {t.mesRdv}</h2>
        {moi.rendezVous.length === 0 && <p className="vide">{t.aucunRdv}</p>}
        <ul className="liste-rdv">
          {moi.rendezVous.map(r => {
            const e = etatRdv(r);
            return (
              <li key={r.id} className={`rdv ${e}`}>
                <div className="rdv-tete">
                  <i className={`pastille-statut ${COULEUR[e]}`}>{t.statutRdv[e]}</i>
                  <span className="rdv-type"><Icone nom={r.type === 'video' ? 'telephone' : 'maison'} taille={16} /> {t.typeRdv[r.type]}</span>
                </div>
                <strong>{r.motif}</strong>
                {e === 'demande' && <small>{t.creneauxProposes} : {dateHeure(r.creneau_1, t)} · {dateHeure(r.creneau_2, t)}</small>}
                {(e === 'confirme' || e === 'passe') && <p className="rdv-date">{dateHeure(r.date_rdv, t)}</p>}
                {r.note_medecin && <small className="note-medecin">{t.motMedecin} : {r.note_medecin}</small>}
                {e === 'confirme' && r.lien_video && (
                  <>
                    <button className="plein" onClick={() => setVideo(r)}><Icone nom="telephone" taille={16} /> {t.rejoindreVideo}</button>
                    <small className="note">{tv.avertissement}</small>
                  </>
                )}
                {r.type === 'video' && (e === 'confirme' || e === 'passe') && <CompteRenduVideo rdvId={r.id} t={tv} />}
                {(e === 'demande' || e === 'confirme') && (
                  <button className="lien-annuler" disabled={envoi.enCours}
                    onClick={() => envoi.essayer(async () => { await annulerRendezVous(r.id); await rafraichir(); })}>{t.annulerRdv}</button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="carte-patient">
        <h2><Icone nom="horloge" /> {t.demanderRdv}</h2>
        <form className="form-rdv" onSubmit={demander}>
          <label>{t.motif}
            <input value={motif} onChange={e => setMotif(e.target.value)} maxLength={300} required placeholder={t.motifExemple} />
          </label>
          <div className="oui-non">
            {['cabinet', 'video'].map(v => (
              <label key={v} className={type === v ? 'choisi' : ''}>
                <input type="radio" name="type" checked={type === v} onChange={() => setType(v)} />
                <Icone nom={v === 'video' ? 'telephone' : 'maison'} taille={16} /> {t.typeRdv[v]}
              </label>
            ))}
          </div>
          <label>{t.creneau1}<input type="datetime-local" min={maintenant} value={c1} onChange={e => setC1(e.target.value)} required /></label>
          <label>{t.creneau2}<input type="datetime-local" min={maintenant} value={c2} onChange={e => setC2(e.target.value)} required /></label>
          {type === 'video' && <small className="note">{tv.avertissement}</small>}
          {(erreurForm || envoi.erreur) && <p className="erreur" role="alert">{erreurForm || envoi.erreur}</p>}
          <button className="plein" disabled={envoi.enCours}>{t.envoyerDemande}</button>
          <small>{t.medecinConfirme}</small>
        </form>
      </section>
      {video && <FenetreVideo rdvId={video.id} role="patient" titre={video.motif} t={tv} onFermer={() => setVideo(null)} />}
    </div>
  );
}

// ---------- Le renouvellement d'un traitement (dans la page Mes médicaments) ----------
export function Renouvellement({ t, moi, rafraichir, date }) {
  const envoi = useEnvoi(t);
  const derniereDemande = pr => moi.renouvellements.find(d => d.prescription_id === pr.id);
  const COULEUR = { en_attente: 'ambre', acceptee: 'teal', refusee: 'gris' };
  return (
    <section className="carte-patient">
      <h2><Icone nom="pilule" /> {t.mesTraitements}</h2>
      <ul className="traitements">
        {moi.prescriptions.map(pr => {
          const d = derniereDemande(pr);
          return (
            <li key={pr.id}>
              <div>
                <strong>{pr.medicament}</strong>
                {pr.date_prescription && <small>{t.prescritLe} {date(pr.date_prescription)}</small>}
                {d?.reponse && <small className="note-medecin">{t.motMedecin} : {d.reponse}</small>}
              </div>
              {d?.statut === 'en_attente'
                ? <i className="pastille-statut ambre">{t.statutRenouv.en_attente}</i>
                : <span className="traitement-actions">
                    {d && <i className={`pastille-statut ${COULEUR[d.statut]}`}>{t.statutRenouv[d.statut]}</i>}
                    <button disabled={envoi.enCours}
                      onClick={() => envoi.essayer(async () => { await demanderRenouvellement(moi.id, pr.id); await rafraichir(); })}>
                      {t.demanderRenouv}
                    </button>
                  </span>}
            </li>
          );
        })}
      </ul>
      {envoi.erreur && <p className="erreur" role="alert">{envoi.erreur}</p>}
    </section>
  );
}
