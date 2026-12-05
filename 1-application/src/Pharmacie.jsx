// Pharmacie.jsx : l'espace pharmacie (lot D)
// Le pharmacien voit SEULEMENT les ordonnances envoyées à sa pharmacie (règles RLS du fichier 10).
// Il refait le contrôle néphrotoxique avec le DFG recopié sur l'ordonnance, puis délivre ou refuse (avec un motif).
import { useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import { rechargerSiConnecte, useRetourAuPremierPlan } from './synchro';
import { chargerOrdonnancesPharmacie, traiterOrdonnance } from './donnees';
import { verifierOrdonnance } from './nephrotoxicite';
import { Avertissements } from './ReseauMedecin';
import { Coquille, EnTete, Avatar, enTransition } from './Coquille';
import { Icone } from './Icones';
import { useMaintenant } from './horloge';

const dateHeure = d => new Date(d).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

export default function Pharmacie({ quitter, compte }) {
  const [ordonnances, setOrdonnances] = useState(null);
  const [pharmacie, setPharmacie] = useState(null);
  const [erreur, setErreur] = useState('');
  const [vue, setVue] = useState('attente');
  const [annonce, setAnnonce] = useState('');

  async function rafraichir() {
    try { setOrdonnances(await chargerOrdonnancesPharmacie()); } catch (e) { setErreur(e.message); }
  }
  useEffect(() => {
    rafraichir();
    supabase.from('pharmacies').select('*').eq('user_id', compte.id).then(({ data }) => setPharmacie(data?.[0] ?? null));
  }, [compte.id]);
  // L'écran suit l'heure : recalcul chaque minute, rechargement au retour dans l'app et à minuit
  useMaintenant(rafraichir);

  // Temps réel : une ordonnance signée par le médecin arrive tout de suite
  const derniers = useRef(rafraichir);
  useEffect(() => { derniers.current = rafraichir; });
  useEffect(() => {
    const canal = supabase.channel('pharmacie')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ordonnances' }, () => {
        setAnnonce('Nouvelle ordonnance reçue'); setTimeout(() => derniers.current(), 800); // les lignes arrivent juste après
      })
      .subscribe(rechargerSiConnecte(() => derniers.current())); // rattrape ce qui a été manqué pendant une coupure
    return () => { supabase.removeChannel(canal); };
  }, []);
  useRetourAuPremierPlan(rafraichir);
  useEffect(() => { if (!annonce) return; const m = setTimeout(() => setAnnonce(''), 5000); return () => clearTimeout(m); }, [annonce]);

  const aTraiter = ordonnances?.filter(o => o.statut === 'envoyee') ?? [];
  const traitees = ordonnances?.filter(o => o.statut !== 'envoyee') ?? [];
  const aller = v => enTransition(() => { setVue(v); window.scrollTo(0, 0); });
  const menu = [
    { id: 'attente', libelle: 'À délivrer', icone: 'pilule', actif: vue === 'attente', aller: () => aller('attente'), nombre: aTraiter.length },
    { id: 'traitees', libelle: 'Traitées', icone: 'journal', actif: vue === 'traitees', aller: () => aller('traitees') },
  ];
  const liste = vue === 'attente' ? aTraiter : traitees;

  return (
    <Coquille espace="pharmacie" menu={menu} annonce={annonce}
      enTete={<EnTete titre={vue === 'attente' ? 'Ordonnances à délivrer' : 'Ordonnances traitées'}
        sousTitre="Ordonnances électroniques envoyées par les médecins"
        utilisateur={{ nom: pharmacie?.nom ?? 'Pharmacie', role: 'Pharmacien', couleur: 'teal' }} />}
      pied={<><span>Yaqadha · Espace pharmacie</span><small>Veiller sur le rein, avant la dialyse</small>
        <button onClick={quitter}><Icone nom="sortie" taille={18} /> Se déconnecter</button></>}>
      {erreur && <p className="erreur">La base ne répond pas : {erreur}</p>}
      {!erreur && !ordonnances && <p className="attente">Chargement des ordonnances…</p>}
      {ordonnances && liste.length === 0 && <p className="vide">{vue === 'attente' ? 'Aucune ordonnance à délivrer.' : 'Aucune ordonnance traitée.'}</p>}
      <div className="liste-ordonnances">
        {liste.map(o => <CarteOrdonnance key={o.id} o={o} rafraichir={rafraichir} />)}
      </div>
      <small className="note">Le pharmacien ne voit que le nom, l'âge et le dernier DFG recopiés sur l'ordonnance : pas le dossier du patient.</small>
    </Coquille>
  );
}

function CarteOrdonnance({ o, rafraichir }) {
  const [motif, setMotif] = useState('');
  const [refus, setRefus] = useState(false);
  const [etat, setEtat] = useState({ envoi: false, erreur: '' });
  // Le contrôle refait ici, avec le DFG recopié à la signature
  const avertissements = verifierOrdonnance(o.ordonnance_lignes.map(l => l.medicament), o.dfg_au_moment);

  async function traiter(statut) {
    setEtat({ envoi: true, erreur: '' });
    try { await traiterOrdonnance(o.id, statut, motif.trim()); await rafraichir(); }
    catch (e) { setEtat({ envoi: false, erreur: e.message }); }
  }

  return (
    <section className={`carte-ordonnance ${o.statut}`}>
      <div className="ordonnance-tete">
        <Avatar nom={o.patient_nom} rond />
        <div><strong>{o.patient_nom}</strong><small>{o.patient_age ? `${o.patient_age} ans · ` : ''}reçue le {dateHeure(o.cree_le)}</small></div>
        <span className="dfg-recopie">DFG <b>{o.dfg_au_moment ?? '—'}</b></span>
      </div>
      <table className="resultats">
        <thead><tr><th>Médicament</th><th>Posologie</th><th>Durée</th></tr></thead>
        <tbody>
          {o.ordonnance_lignes.map(l => (
            <tr key={l.id}><td><b>{l.medicament}</b></td><td>{l.posologie}</td><td>{l.duree_jours ? `${l.duree_jours} j` : '—'}</td></tr>
          ))}
        </tbody>
      </table>
      <div className="controle">
        <small>Contrôle rénal à la délivrance</small>
        <Avertissements liste={avertissements} />
        {o.alertes?.length > 0 && <small className="note">Le médecin a vu ces avertissements à la signature et a maintenu la prescription.</small>}
      </div>

      {o.statut === 'envoyee' ? (
        <>
          {refus && <input value={motif} onChange={e => setMotif(e.target.value)} maxLength={300} placeholder="Motif du refus (transmis au médecin et au patient)" autoFocus />}
          <div className="actions">
            {!refus && <button className="plein" disabled={etat.envoi} onClick={() => traiter('delivree')}><Icone nom="coche" taille={16} /> Délivrer</button>}
            {!refus && <button disabled={etat.envoi} onClick={() => setRefus(true)}>Refuser</button>}
            {refus && <button className="plein" disabled={etat.envoi || !motif.trim()} onClick={() => traiter('refusee')}>Confirmer le refus</button>}
            {refus && <button onClick={() => { setRefus(false); setMotif(''); }}>Annuler</button>}
          </div>
        </>
      ) : (
        <p className={`pastille-statut ${o.statut === 'delivree' ? 'teal' : 'gris'}`}>
          {o.statut === 'delivree' ? 'Délivrée' : `Refusée : ${o.motif_refus}`} · {dateHeure(o.traitee_le)}
        </p>
      )}
      {etat.erreur && <p className="erreur">{etat.erreur}</p>}
    </section>
  );
}
