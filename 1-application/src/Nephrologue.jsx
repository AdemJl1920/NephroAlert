// Nephrologue.jsx : l'espace néphrologue, la télé-expertise (lot D)
// Le néphrologue voit SEULEMENT les patients pour lesquels un généraliste lui demande un avis (règles RLS du fichier 10).
// Il lit le dossier (bilans, KDIGO, tension, traitements) et répond par écrit. Il ne modifie rien dans le dossier.
import { useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import { rechargerSiConnecte, useRetourAuPremierPlan } from './synchro';
import { chargerTout, repondreAvis } from './donnees';
import { TableauKdigo, CarteKfre } from './Outils';
import { Coquille, EnTete, Avatar, couleurDe, enTransition } from './Coquille';
import { Icone } from './Icones';
import { useMaintenant } from './horloge';

const date = d => new Date(d).toLocaleDateString('fr-FR');

export default function Nephrologue({ quitter, compte }) {
  const [patients, setPatients] = useState(null);
  const [erreur, setErreur] = useState('');
  const [vue, setVue] = useState('attente');
  const [choisi, setChoisi] = useState(null); // id de l'avis ouvert
  const [annonce, setAnnonce] = useState('');

  async function rafraichir() {
    try { setPatients(await chargerTout()); } catch (e) { setErreur(e.message); }
  }
  useEffect(() => { rafraichir(); }, []);
  // L'écran suit l'heure : recalcul chaque minute, rechargement au retour dans l'app et à minuit
  useMaintenant(rafraichir);
  const derniers = useRef(rafraichir);
  useEffect(() => { derniers.current = rafraichir; });
  useEffect(() => {
    const canal = supabase.channel('nephrologue')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'avis_nephro' }, () => {
        setAnnonce('Nouvelle demande d\'avis'); derniers.current();
      })
      .subscribe(rechargerSiConnecte(() => derniers.current())); // rattrape ce qui a été manqué pendant une coupure
    return () => { supabase.removeChannel(canal); };
  }, []);
  useRetourAuPremierPlan(rafraichir);
  useEffect(() => { if (!annonce) return; const m = setTimeout(() => setAnnonce(''), 5000); return () => clearTimeout(m); }, [annonce]);

  // Toutes les demandes, avec leur patient
  const demandes = (patients ?? []).flatMap(p => p.avis.map(a => ({ a, p })))
    .sort((x, y) => new Date(y.a.demande_le) - new Date(x.a.demande_le));
  const enAttente = demandes.filter(d => d.a.statut === 'en_attente');
  const repondues = demandes.filter(d => d.a.statut === 'repondu');
  const ouverte = demandes.find(d => d.a.id === choisi);
  const aller = v => enTransition(() => { setVue(v); setChoisi(null); window.scrollTo(0, 0); });
  const menu = [
    { id: 'attente', libelle: 'Avis à donner', icone: 'message', actif: vue === 'attente' && !ouverte, aller: () => aller('attente'), nombre: enAttente.length },
    { id: 'repondues', libelle: 'Avis donnés', icone: 'journal', actif: vue === 'repondues' && !ouverte, aller: () => aller('repondues') },
  ];
  const liste = vue === 'attente' ? enAttente : repondues;

  return (
    <Coquille espace="nephrologue" menu={menu} annonce={annonce}
      enTete={<EnTete titre={ouverte ? 'Demande d\'avis' : vue === 'attente' ? 'Avis à donner' : 'Avis donnés'}
        sousTitre="Télé-expertise : les généralistes vous adressent un dossier"
        utilisateur={{ nom: 'Néphrologue', role: 'Avis spécialisé', couleur: 'violet' }} />}
      pied={<><span>Yaqadha · Espace néphrologue</span><small>Veiller sur le rein, avant la dialyse</small>
        <button onClick={quitter}><Icone nom="sortie" taille={18} /> Se déconnecter</button></>}>
      {erreur && <p className="erreur">La base ne répond pas : {erreur}</p>}
      {!erreur && !patients && <p className="attente">Chargement…</p>}

      {!ouverte && patients && (
        <div className="liste-ordonnances">
          {liste.length === 0 && <p className="vide">{vue === 'attente' ? 'Aucune demande en attente.' : 'Aucun avis donné.'}</p>}
          {liste.map(({ a, p }) => (
            <button key={a.id} className="carte-demande-avis" onClick={() => enTransition(() => { setChoisi(a.id); window.scrollTo(0, 0); })}>
              <Avatar nom={p.nom} rond />
              <div><strong>{p.nom}</strong><small>{p.age} ans · demandé le {date(a.demande_le)}</small><span>{a.question}</span></div>
              <i className={`pastille-statut ${a.statut === 'repondu' ? 'teal' : 'ambre'}`}>{a.statut === 'repondu' ? 'Répondu' : 'À donner'}</i>
            </button>
          ))}
        </div>
      )}

      {ouverte && <DossierAvis a={ouverte.a} p={ouverte.p} compte={compte} rafraichir={rafraichir} retour={() => enTransition(() => setChoisi(null))} />}
    </Coquille>
  );
}

function DossierAvis({ a, p, compte, rafraichir, retour }) {
  const [reponse, setReponse] = useState(a.reponse ?? '');
  const [etat, setEtat] = useState({ envoi: false, erreur: '' });
  const f = p.analyse.faits;
  const bilans = [...p.bilans].sort((x, y) => new Date(y.date_bilan) - new Date(x.date_bilan));

  async function envoyer(e) {
    e.preventDefault();
    setEtat({ envoi: true, erreur: '' });
    try { await repondreAvis(a.id, reponse.trim(), compte.id); await rafraichir(); retour(); }
    catch (err) { setEtat({ envoi: false, erreur: err.message }); }
  }

  return (
    <>
      <button className="retour" onClick={retour}>Toutes les demandes</button>
      <header className="fiche-tete">
        <Avatar nom={p.nom} couleur={couleurDe(p.id)} grand />
        <div className="fiche-identite">
          <h1>{p.nom}</h1>
          <p>
            <span>{p.age} ans · {p.sexe === 'F' ? 'Femme' : 'Homme'}</span>
            <span className="puces">{[p.diabete && 'Diabète', p.hta && 'HTA'].filter(Boolean).map(t => <i key={t}>{t}</i>)}</span>
          </p>
        </div>
      </header>
      <div className="fiche">
        <div className="fiche-gauche">
          <section className="question-avis">
            <h2>Question du médecin traitant</h2>
            <p>{a.question}</p>
            <small>Demandée le {date(a.demande_le)}</small>
          </section>
          <section>
            <h2>Bilans</h2>
            <table className="resultats">
              <thead><tr><th>Date</th><th>DFG</th><th>RAC (mg/g)</th><th>HbA1c (%)</th></tr></thead>
              <tbody>{bilans.map(b => <tr key={b.id}><td>{date(b.date_bilan)}</td><td>{b.dfg}</td><td>{b.rac ?? '—'}</td><td>{b.hba1c ?? '—'}</td></tr>)}</tbody>
            </table>
          </section>
          <TableauKdigo dfg={f.dfg} rac={f.rac} />
        </div>
        <aside className="fiche-cote">
          {f.dfg != null && f.dfg < 60 && (
            <section className="carte-kfre">
              <h2>Risque de dialyse ou de greffe</h2>
              <CarteKfre patient={p} dfg={f.dfg} rac={f.rac} />
            </section>
          )}
          <section>
            <h2>Tension et traitements</h2>
            <p>Tension moyenne en auto-mesure : <b>{f.systoliqueMoyenne != null ? `${f.systoliqueMoyenne}/${f.diastoliqueMoyenne}` : '—'}</b></p>
            <ul>{p.prescriptions.map(pr => <li key={pr.id}>{pr.medicament}{pr.est_ains && <b className="erreur"> (AINS)</b>}</li>)}</ul>
          </section>
          <section className="avis-reponse">
            <h2>Votre avis</h2>
            <form onSubmit={envoyer}>
              <textarea rows={8} maxLength={2000} value={reponse} onChange={e => setReponse(e.target.value)}
                placeholder="Conduite à tenir, examens à demander, délai de consultation en néphrologie…" />
              <div className="actions">
                <small>{reponse.length}/2000</small>
                <button className="plein" disabled={!reponse.trim() || etat.envoi}>{a.statut === 'repondu' ? 'Modifier l\'avis' : 'Envoyer l\'avis'}</button>
              </div>
            </form>
            {etat.erreur && <p className="erreur">{etat.erreur}</p>}
          </section>
        </aside>
      </div>
    </>
  );
}
