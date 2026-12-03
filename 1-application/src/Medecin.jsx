import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Logo } from './App';
import { chargerTout, synchroniserAlertes, deciderAlerte, ajouterBilan } from './donnees';
import { MODELE } from './modeleIA';
import './urgences.css';
import { Evaluation, Regles, Cohorte } from './Explications';
import { TableauKdigo, CarteKfre, Simulateur, SyntheseDossier, CourrierNephro, MessagePatient } from './Outils';
import { TableauDeBord, Journal } from './Pilotage';
import { dfgCkdEpi } from './clinique';
import { supabase } from './supabase';
import { ImportLabo, Rappels } from './Echanges';
import { bundleFhir, telechargerJson } from './fhir';

// Onglet CHARLS : chargé seulement en local (npm run dev), jamais dans la version en ligne.
const CohorteCharls = import.meta.env.DEV ? lazy(() => import('./CohorteCharls')) : null;
// Changer d'écran en douceur (View Transitions) : le navigateur photographie l'écran avant,
// applique le changement, puis anime le passage de l'ancien au nouveau (animations dans yaqadha.css).
// flushSync force React à afficher le nouvel écran tout de suite, pendant la transition.
// Navigateur trop ancien ou « réduire les animations » activé : changement immédiat, comme avant.
function enTransition(changer) {
  const sansAnimation = !document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (sansAnimation) { changer(); return; }
  document.startViewTransition(() => flushSync(changer));
}

const terrain = p => [p.diabete && 'Diabète', p.hta && 'HTA'].filter(Boolean);
const enAttente = p => p.alertes.filter(a => a.statut === 'en_attente').length;

export default function Medecin({ quitter }) {
  const [patients, setPatients] = useState(null);
  const [choisi, setChoisi] = useState(null); // id du patient ouvert
  const [erreur, setErreur] = useState('');
  const [vue, setVue] = useState('tableau'); // onglet affiché : le tableau de bord en premier

  // Recharge la base, enregistre les nouvelles alertes, puis recharge si besoin
  async function rafraichir() {
    try {
      let liste = await chargerTout();
      if (await synchroniserAlertes(liste)) liste = await chargerTout();
      liste.sort((a, b) => b.analyse.ordre - a.analyse.ordre);
      setPatients(liste);
    } catch (e) { setErreur(e.message); }
  }
  useEffect(() => { rafraichir(); }, []);

  // Temps réel (Supabase Realtime) : dès qu'un patient envoie une mesure ou qu'un bilan arrive,
  // la base prévient ce navigateur, qui recharge les dossiers et relance le moteur de règles.
  const [annonce, setAnnonce] = useState('');
  const derniers = useRef({ rafraichir, patients });
  useEffect(() => { derniers.current = { rafraichir, patients }; });
  useEffect(() => {
    // Plusieurs événements rapprochés (import CSV) : un seul rechargement, une demi-seconde après le dernier
    let minuteur;
    const recharger = () => { clearTimeout(minuteur); minuteur = setTimeout(() => derniers.current.rafraichir(), 500); };
    const nomDe = id => derniers.current.patients?.find(p => p.id === id)?.nom ?? 'un patient';
    const canal = supabase.channel('suivi-medecin')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mesures_capteur' }, ({ new: m }) => {
        setAnnonce(`Nouvelle mesure reçue de ${nomDe(m.patient_id)} : ${m.systolique}/${m.diastolique}`);
        recharger();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'bilans_labo' }, ({ new: b }) => {
        setAnnonce(`Nouveau bilan pour ${nomDe(b.patient_id)} : DFG ${b.dfg}`);
        recharger();
      })
      .subscribe();
    return () => { clearTimeout(minuteur); supabase.removeChannel(canal); };
  }, []);
  useEffect(() => {
    if (!annonce) return;
    const t = setTimeout(() => setAnnonce(''), 6000);
    return () => clearTimeout(t);
  }, [annonce]);

  const patient = patients?.find(p => p.id === choisi);

  // Sur téléphone, les onglets sont rangés derrière le bouton ☰ : choisir un onglet referme le menu
  const [menuOuvert, setMenuOuvert] = useState(false);
  // aller(onglet, en plus) : change d'onglet ; « en plus » regroupe un autre changement dans la même animation
  const aller = (v, enPlus) => enTransition(() => { setVue(v); enPlus?.(); setMenuOuvert(false); window.scrollTo(0, 0); });
  const ouvrirDepuis = id => aller('patients', () => setChoisi(id));
  useEffect(() => {
    if (!menuOuvert) return;
    const fermer = e => { if (e.key === 'Escape') setMenuOuvert(false); };
    document.addEventListener('keydown', fermer);
    document.body.classList.add('menu-ouvert'); // la page derrière ne défile plus
    return () => { document.removeEventListener('keydown', fermer); document.body.classList.remove('menu-ouvert'); };
  }, [menuOuvert]);

  return (
    <div className="cabinet">
      <aside className={menuOuvert ? 'rail ouvert' : 'rail'}>
        <div className="rail-haut">
          <Logo />
          <button className="burger" aria-label={menuOuvert ? 'Fermer le menu' : 'Ouvrir le menu'} aria-expanded={menuOuvert}
            aria-controls="menu-medecin" onClick={() => setMenuOuvert(!menuOuvert)}>
            <span /><span /><span />
          </button>
        </div>
        <nav id="menu-medecin">
          <button className={vue === 'tableau' ? 'actif' : ''} onClick={() => aller('tableau')}>Tableau de bord</button>
          <button className={vue === 'patients' && !patient ? 'actif' : ''} onClick={() => aller('patients', () => setChoisi(null))}>Patients à risque</button>
          <button className={vue === 'journal' ? 'actif' : ''} onClick={() => aller('journal')}>Journal des décisions</button>
          <button className={vue === 'rappels' ? 'actif' : ''} onClick={() => aller('rappels')}>Rappels aux patients</button>
          <button className={vue === 'import' ? 'actif' : ''} onClick={() => aller('import')}>Import du laboratoire</button>
          {/* Onglets provisoires : seulement pour comprendre le prototype */}
          <p className="rail-titre">Pour comprendre</p>
          <button className={vue === 'evaluation' ? 'actif' : ''} onClick={() => aller('evaluation')}>Évaluation du modèle</button>
          <button className={vue === 'regles' ? 'actif' : ''} onClick={() => aller('regles')}>Règles cliniques</button>
          {CohorteCharls && <button className={vue === 'charls' ? 'actif' : ''} onClick={() => aller('charls')}>Cohorte CHARLS (local)</button>}
          <button className={vue === 'cohorte' ? 'actif' : ''} onClick={() => aller('cohorte')}>Cohorte Tawam</button>
        </nav>
        <div className="rail-pied">
          <span>Dr. Démo</span>
          <button onClick={quitter}>Se déconnecter</button>
        </div>
      </aside>

      <main className={vue === 'tableau' ? 'contenu large' : 'contenu'}>
        {erreur && <p className="erreur">La base ne répond pas : {erreur}</p>}
        {!erreur && !patients && <p className="attente">Chargement des dossiers…</p>}
        {vue === 'patients' && patients && !patient && <Liste patients={patients} ouvrir={id => enTransition(() => { setChoisi(id); window.scrollTo(0, 0); })} />}
        {vue === 'patients' && patient && <Fiche patient={patient} retour={() => enTransition(() => setChoisi(null))} rafraichir={rafraichir} />}
        {vue === 'tableau' && patients && <TableauDeBord patients={patients} urgences={<AlertesUrgentes patients={patients} ouvrir={ouvrirDepuis} />} />}
        {vue === 'journal' && patients && <Journal patients={patients} ouvrir={ouvrirDepuis} />}
        {vue === 'rappels' && patients && <Rappels patients={patients} rafraichir={rafraichir} />}
        {vue === 'import' && patients && <ImportLabo patients={patients} rafraichir={rafraichir} />}
        {vue === 'evaluation' && <Evaluation />}
        {vue === 'regles' && patients && <Regles patients={patients} />}
        {CohorteCharls && vue === 'charls' && <Suspense fallback={<p className="vide">Chargement…</p>}><CohorteCharls /></Suspense>}
        {vue === 'cohorte' && <Cohorte />}
      </main>
      {annonce && <div className="annonce" role="status">{annonce}</div>}
    </div>
  );
}

// Les filtres de la liste : chacun est une question simple posée à l'analyse du patient
const FILTRES = {
  tous: { nom: 'Tous', garder: () => true },
  eleve: { nom: 'Risque élevé', garder: p => p.analyse.ia.statut === 'calcule' && p.analyse.niveau === 'eleve' },
  moyen: { nom: 'Modéré', garder: p => p.analyse.ia.statut === 'calcule' && p.analyse.niveau === 'moyen' },
  faible: { nom: 'Faible', garder: p => p.analyse.niveau === 'faible' },
  mrc: { nom: 'MRC présente', garder: p => p.analyse.ia.statut === 'mrc_presente' },
  attente: { nom: 'Alertes à décider', garder: p => enAttente(p) > 0 },
  retard: { nom: 'Dépistage à faire', garder: p => !p.analyse.faits.aUnBilan || p.analyse.faits.joursDepuisBilan > 365 },
};

function Liste({ patients, ouvrir }) {
  const [filtre, setFiltre] = useState('tous');
  const [recherche, setRecherche] = useState('');
  const visibles = patients
    .filter(FILTRES[filtre].garder)
    .filter(p => p.nom.toLowerCase().includes(recherche.trim().toLowerCase()));
  const eleves = patients.filter(p => p.analyse.niveau === 'eleve').length;
  const aValider = patients.reduce((n, p) => n + enAttente(p), 0);

  return (
    <>
      <h1>Patients à risque</h1>
      <p className="resume">
        {patients.length} patients suivis, dont <strong>{eleves} à risque élevé</strong>.{' '}
        {aValider > 0 ? <><strong>{aValider} alertes</strong> attendent votre décision.</> : 'Aucune alerte en attente.'}
      </p>

      <div className="filtres-liste">
        <input type="search" placeholder="Rechercher un patient" value={recherche} onChange={e => setRecherche(e.target.value)} />
        {Object.entries(FILTRES).map(([cle, f]) => (
          <button key={cle} className={filtre === cle ? 'actif' : ''} onClick={() => setFiltre(cle)}>
            {f.nom} <small>{patients.filter(f.garder).length}</small>
          </button>
        ))}
      </div>

      <div className="registre">
        <div className="registre-tete">
          <span>Patient</span><span>Terrain</span><span>Dernier DFG</span><span>Risque</span><span>À valider</span>
        </div>
        {visibles.length === 0 && <p className="vide aucun">Aucun patient ne correspond à ce filtre.</p>}
        {visibles.map(p => (
          <button key={p.id} className="ligne" onClick={() => ouvrir(p.id)}>
            <span className="qui"><strong>{p.nom}</strong><small>{p.age} ans</small></span>
            <span className="puces">{terrain(p).map(t => <i key={t}>{t}</i>)}</span>
            <span className="chiffre">{p.bilans.at(-1)?.dfg ?? <small>Aucun bilan</small>}</span>
            <Jauge analyse={p.analyse} />
            <span className={enAttente(p) ? 'compte' : 'compte vide'}>{enAttente(p)}</span>
          </button>
        ))}
      </div>
      <p className="note">
        Risque de MRC à 4 ans, prédit par une régression logistique apprise sur 6 337 adultes de la cohorte CHARLS (Chine)
        et validée sur la cohorte Tawam (Émirats). Alerte au-delà de {MODELE.seuilAlerte * 100} %. Outil d'aide : la décision reste au médecin.
      </p>
    </>
  );
}

// ---------- Alertes urgentes : affichées à droite du tableau de bord ----------
// « Urgent » = une alerte en attente qui demande d'agir vite, du plus grave au moins grave :
// un AINS avec un rein déjà atteint, une chute rapide du DFG, une MRC confirmée.
// Les autres alertes (risque IA, albuminurie, tension, dépistage) restent dans la fiche du patient.
const URGENTES = {
  nephrotoxique: 'Médicament néphrotoxique',
  progression_rapide: 'Chute rapide du DFG',
  mrc_confirmee: 'MRC confirmée',
};
const ORDRE_URGENCE = Object.keys(URGENTES);

function AlertesUrgentes({ patients, ouvrir }) {
  const enCours = patients.flatMap(p => p.alertes.filter(a => a.statut === 'en_attente').map(a => ({ ...a, patient: p })));
  const urgentes = enCours
    .filter(a => URGENTES[a.type])
    .sort((a, b) => ORDRE_URGENCE.indexOf(a.type) - ORDRE_URGENCE.indexOf(b.type));
  const autres = enCours.length - urgentes.length;

  return (
    <aside className="urgences">
      <h2>Alertes urgentes <span className="urgences-nb">{urgentes.length}</span></h2>
      {urgentes.length === 0 && <p className="vide">Aucune alerte urgente en attente.</p>}
      <ul>
        {urgentes.map(a => (
          <li key={a.id}>
            <button className={`urgence ${a.type}`} onClick={() => ouvrir(a.patient.id)}>
              <span className="urgence-type">{URGENTES[a.type]}</span>
              <strong>{a.patient.nom}</strong>
              <small>{a.message}</small>
            </button>
          </li>
        ))}
      </ul>
      {autres > 0 && (
        <p className="urgences-pied">
          + {autres} autres alertes en attente (risque IA, albuminurie, tension, dépistage), à voir dans chaque fiche.
        </p>
      )}
    </aside>
  );
}

// La jauge de risque : la longueur de la barre suit la probabilité prédite.
// Sans probabilité (MRC déjà là, ou aucun bilan), on affiche un mot à la place.
function Jauge({ analyse }) {
  const { score, niveau, ia } = analyse;
  if (score === null) {
    return <span className={`jauge ${niveau}`}><em>{ia.statut === 'mrc_presente' ? 'MRC présente' : 'À dépister'}</em></span>;
  }
  return (
    <span className={`jauge ${niveau}`}>
      <b>{String(score).replace('.', ',')} %</b>
      <span className="piste"><span style={{ width: `${Math.min(score * 2, 100)}%` }} /></span>
    </span>
  );
}

function Fiche({ patient, retour, rafraichir }) {
  const [creat, setCreat] = useState('');
  const [rac, setRac] = useState('');
  const [hba1c, setHba1c] = useState('');
  const { score, niveau, ia, faits } = patient.analyse;
  // Le DFG est calculé pendant la saisie (CKD-EPI 2021, avec l'âge et le sexe du patient)
  const dfgCalcule = Number(creat) > 0 ? dfgCkdEpi(Number(creat), patient.age, patient.sexe) : null;

  async function decider(id, statut) { await deciderAlerte(id, statut); await rafraichir(); }
  async function envoyerBilan(e) {
    e.preventDefault();
    await ajouterBilan(patient.id, { creatinine: Number(creat), dfg: dfgCalcule, rac: Number(rac), hba1c: hba1c ? Number(hba1c) : null });
    setCreat(''); setRac(''); setHba1c('');
    await rafraichir();
  }

  return (
    <>
      <button className="retour" onClick={retour}>Tous les patients</button>
      <header className="fiche-tete">
        <h1>{patient.nom}</h1>
        <span>{patient.age} ans</span>
        <span className="puces">{terrain(patient).map(t => <i key={t}>{t}</i>)}</span>
        <button className="export-fhir" onClick={() => telechargerJson(bundleFhir(patient), `${patient.nom.replace(/\s+/g, '-')}.fhir.json`)}>
          Exporter le dossier (FHIR)
        </button>
      </header>

      <div className="fiche">
        <div className="fiche-gauche">
        <section className="fiche-courbe">
          <h2>Débit de filtration glomérulaire</h2>
          <Courbe bilans={patient.bilans} />
          {patient.bilans.length > 0 && (
            <table>
              <thead><tr><th>Date</th><th>DFG</th><th>RAC (mg/g)</th><th>HbA1c (%)</th></tr></thead>
              <tbody>
                {[...patient.bilans].reverse().map(b => (
                  <tr key={b.id}><td>{b.date_bilan}</td><td>{b.dfg}</td><td>{b.rac}</td><td>{b.hba1c ?? ''}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          <form onSubmit={envoyerBilan} className="form-bilan">
            <label>Nouveau résultat du laboratoire</label>
            <input type="number" placeholder="Créatinine (µmol/L)" min="20" max="1500" value={creat} onChange={e => setCreat(e.target.value)} required />
            <input type="number" placeholder="RAC (mg/g)" min="0" value={rac} onChange={e => setRac(e.target.value)} required />
            {patient.diabete && <input type="number" step="0.1" placeholder="HbA1c (%)" value={hba1c} onChange={e => setHba1c(e.target.value)} />}
            <button className="plein" disabled={!dfgCalcule}>Ajouter le bilan</button>
            <small className="dfg-calcule">
              {dfgCalcule ? <>DFG calculé (CKD-EPI 2021) : <b>{dfgCalcule}</b> mL/min/1,73 m²</> : 'Le DFG sera calculé à partir de la créatinine, de l\'âge et du sexe.'}
            </small>
          </form>
        </section>

        <TableauKdigo dfg={faits.dfg} rac={faits.rac} />
        {ia.statut === 'calcule' && <Simulateur key={`${patient.id}-${faits.dfg}`} patient={patient} dfg={faits.dfg} />}
        </div>

        <aside className="fiche-cote">
          <section className={`score ${niveau}`}>
            <h2>Risque de MRC à 4 ans</h2>
            {score !== null && <div className="score-valeur">{String(score).replace('.', ',')}<small>%</small></div>}
            {ia.statut === 'mrc_presente' && <p className="score-mot">Le DFG est déjà sous 60 : le modèle ne s'applique plus, ce sont les règles KDIGO qui suivent ce patient.</p>}
            {ia.statut === 'mrc_presente' && <CarteKfre patient={patient} dfg={faits.dfg} rac={faits.rac} />}
            {ia.statut === 'pas_de_bilan' && <p className="score-mot">Aucun bilan : prescrire DFG + RAC pour calculer le risque.</p>}
            {ia.statut === 'calcule' && <Explication ia={ia} />}
          </section>

          <MessagePatient key={`message-${patient.id}`} patient={patient} rafraichir={rafraichir} />
          <SyntheseDossier patient={patient} />
          <CourrierNephro key={patient.id} patient={patient} />

          <section>
            <h2>Alertes proposées</h2>
            {patient.alertes.length === 0 && <p className="vide">Aucune alerte pour ce patient.</p>}
            {patient.alertes.map(a => (
              <div key={a.id} className={`alerte ${a.statut}`}>
                <p>{a.message}</p>
                {a.statut === 'en_attente' ? (
                  <div className="actions">
                    <button className="plein" onClick={() => decider(a.id, 'validee')}>Valider</button>
                    <button onClick={() => decider(a.id, 'rejetee')}>Rejeter</button>
                  </div>
                ) : (
                  <em>{a.statut === 'validee' ? 'Validée' : 'Rejetée'} par le médecin</em>
                )}
              </div>
            ))}
          </section>
        </aside>
      </div>
    </>
  );
}

// Pourquoi ce chiffre : chaque barre montre ce qu'une variable ajoute (vers la droite)
// ou retire (vers la gauche) au risque, par rapport au patient moyen de la cohorte.
function Explication({ ia }) {
  const max = Math.max(...ia.contributions.map(c => Math.abs(c.effet)), 0.01);
  return (
    <>
      <p>Ce qui pèse, comparé au patient moyen</p>
      <ul className="contributions">
        {ia.contributions.map(c => (
          <li key={c.variable}>
            <span>{c.texte}</span>
            <span className="axe-effet">
              <span className={c.effet >= 0 ? 'hausse' : 'baisse'}
                style={{ width: `${(Math.abs(c.effet) / max) * 50}%` }} />
            </span>
          </li>
        ))}
      </ul>
      {ia.remplacees.length > 0 && <p className="remplace">Donnée manquante remplacée : {ia.remplacees.join(', ')}.</p>}
    </>
  );
}

// La courbe du DFG en SVG. La zone sous 60 est teintée : c'est le seuil de la MRC.
function Courbe({ bilans }) {
  if (bilans.length === 0) return <p className="vide">Aucun bilan : ce patient n'a jamais été dépisté.</p>;
  const L = 640, H = 260, g = 44, d = 24, h = 20, b = 34;
  const x = i => (bilans.length === 1 ? (g + L - d) / 2 : g + (i * (L - g - d)) / (bilans.length - 1));
  const y = v => h + ((120 - v) / 100) * (H - h - b); // échelle de 20 à 120
  const points = bilans.map((bl, i) => `${x(i)},${y(bl.dfg)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${L} ${H}`} className="courbe" role="img" aria-label="Évolution du DFG dans le temps">
      <rect x={g} y={y(60)} width={L - g - d} height={y(20) - y(60)} className="zone" />
      {[30, 60, 90, 120].map(v => (
        <g key={v}>
          <line x1={g} x2={L - d} y1={y(v)} y2={y(v)} className={v === 60 ? 'seuil' : 'grille'} />
          <text x={g - 8} y={y(v) + 4} textAnchor="end" className="axe">{v}</text>
        </g>
      ))}
      <text x={L - d - 6} y={y(20) - 8} textAnchor="end" className="zone-nom">Sous 60 : maladie rénale chronique</text>
      <polyline points={points} className="trace" />
      {bilans.map((bl, i) => (
        <g key={bl.id}>
          <circle cx={x(i)} cy={y(bl.dfg)} r="5" className={bl.dfg < 60 ? 'point bas' : 'point'} />
          <text x={x(i)} y={y(bl.dfg) - 12} textAnchor="middle" className="valeur">{bl.dfg}</text>
          {/* Première et dernière date calées sur les bords : elles ne sont pas coupées sur un petit écran */}
          <text x={x(i)} y={H - 10} className="axe"
            textAnchor={bilans.length > 1 && i === 0 ? 'start' : bilans.length > 1 && i === bilans.length - 1 ? 'end' : 'middle'}>
            {bl.date_bilan.slice(0, 7)}
          </text>
        </g>
      ))}
    </svg>
  );
}
