// ReseauPatient.jsx : le réseau de soins vu par le patient (lot D)
// - Mes ordonnances : l'état de chaque ordonnance électronique (envoyée, délivrée, refusée)
// - Ma pharmacie : le patient choisit où ses ordonnances sont envoyées
// - Mes aidants : qui a accès, et le bouton pour retirer l'accès
import { useEffect, useState } from 'react';
import { chargerPharmacies, choisirPharmacie, retirerAidant } from './donnees';
import { useEnvoi } from './EchangesPatient';
import { Icone } from './Icones';

const COULEUR = { envoyee: 'ambre', delivree: 'teal', refusee: 'gris' };

export function MesOrdonnances({ t, moi, date }) {
  if (!moi.ordonnances.length) return null;
  return (
    <section className="carte-patient">
      <h2><Icone nom="journal" /> {t.mesOrdonnances}</h2>
      <ul className="traitements">
        {moi.ordonnances.map(o => (
          <li key={o.id}>
            <div>
              <strong>{o.ordonnance_lignes.map(l => l.medicament).join(', ')}</strong>
              <small>{date(o.cree_le)}</small>
              {o.motif_refus && <small className="note-medecin">{o.motif_refus}</small>}
            </div>
            <i className={`pastille-statut ${COULEUR[o.statut]}`}>{t.statutOrdonnance[o.statut]}</i>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function MaPharmacie({ t, moi, rafraichir }) {
  const [pharmacies, setPharmacies] = useState([]);
  const envoi = useEnvoi(t);
  useEffect(() => { chargerPharmacies().then(setPharmacies).catch(() => setPharmacies([])); }, []);
  if (!pharmacies.length) return null; // fichier 10 pas encore exécuté
  return (
    <section className="carte-patient">
      <h2><Icone nom="pilule" /> {t.maPharmacie}</h2>
      <small>{moi.pharmacie_id ? t.pharmacieTexte : t.aucunePharmacie}</small>
      <select value={moi.pharmacie_id ?? ''} disabled={envoi.enCours} aria-label={t.choisirPharmacie}
        onChange={e => envoi.essayer(async () => { await choisirPharmacie(e.target.value); await rafraichir(); })}>
        <option value="" disabled>{t.choisirPharmacie}</option>
        {pharmacies.map(p => <option key={p.id} value={p.id}>{p.nom}{p.adresse ? ` — ${p.adresse}` : ''}</option>)}
      </select>
      {envoi.erreur && <p className="erreur" role="alert">{envoi.erreur}</p>}
    </section>
  );
}

export function MesAidants({ t, moi, date, rafraichir }) {
  const envoi = useEnvoi(t);
  return (
    <section className="carte-patient">
      <h2><Icone nom="patients" /> {t.mesAidants}</h2>
      <small>{t.aidantTexte}</small>
      {moi.aidants.length === 0 && <p className="vide">{t.aucunAidant}</p>}
      <ul className="traitements">
        {moi.aidants.map(a => (
          <li key={a.id}>
            <div><strong>{a.nom}</strong>{a.lien && <small>{a.lien}</small>}</div>
            {a.revoque_le
              ? <i className="pastille-statut gris">{t.accesRetire} {date(a.revoque_le)}</i>
              : <button disabled={envoi.enCours} onClick={() => envoi.essayer(async () => { await retirerAidant(a.id); await rafraichir(); })}>{t.retirerAcces}</button>}
          </li>
        ))}
      </ul>
      {envoi.erreur && <p className="erreur" role="alert">{envoi.erreur}</p>}
    </section>
  );
}
