// Pilotage.jsx : la vue d'ensemble du médecin
// - Tableau de bord de la population suivie
// - Journal des décisions (traçabilité : qui a validé ou rejeté quelle alerte, et quand)
import { stadeG, STADES_G } from './clinique';
import './outils.css';
import { Icone } from './Icones';

export const LIBELLES_ALERTES = {
  risque_ia: 'Risque élevé prédit par l\'IA',
  albuminurie: 'Albuminurie',
  progression_rapide: 'Chute rapide du DFG',
  mrc_confirmee: 'MRC confirmée',
  nephrotoxique: 'Médicament néphrotoxique',
  hta_non_controlee: 'HTA non contrôlée',
  depistage_retard: 'Dépistage en retard',
  glycemie_elevee: 'Glycémie élevée à domicile',
  symptomes: 'Symptômes signalés',
  observance: 'Observance faible',
};

// Une barre horizontale : nom, barre proportionnelle, effectif
function Barres({ lignes, total }) {
  return (
    <div className="barres-pilotage">
      {lignes.map(l => (
        <div key={l.nom} className="bp-ligne">
          <span>{l.nom}</span>
          <span className="bp-piste"><span className={l.classe ?? ''} style={{ width: `${total ? (l.n / total) * 100 : 0}%` }} /></span>
          <b>{l.n}</b>
        </div>
      ))}
    </div>
  );
}

// urgences : le panneau « Alertes urgentes », fourni par Medecin.jsx, affiché à droite
// detail : affiché sous la partie « maquette Figma » (TableauFigma) : on saute le titre et les indicateurs
export function TableauDeBord({ patients, urgences, detail }) {
  const aRisque = patients.filter(p => p.analyse.faits.aRisque);
  const aJour = aRisque.filter(p => p.analyse.faits.aUnBilan && p.analyse.faits.joursDepuisBilan <= 365).length;
  const alertes = patients.flatMap(p => p.alertes);
  const compte = statut => alertes.filter(a => a.statut === statut).length;
  const n = filtre => patients.filter(filtre).length;

  const risques = [
    { nom: 'MRC déjà présente', n: n(p => p.analyse.ia.statut === 'mrc_presente'), classe: 'mrc' },
    { nom: 'Risque élevé (≥ 4 %)', n: n(p => p.analyse.ia.statut === 'calcule' && p.analyse.niveau === 'eleve'), classe: 'eleve' },
    { nom: 'Risque modéré (2–4 %)', n: n(p => p.analyse.niveau === 'moyen' && p.analyse.ia.statut === 'calcule'), classe: 'moyen' },
    { nom: 'Risque faible (< 2 %)', n: n(p => p.analyse.niveau === 'faible'), classe: 'faible' },
    { nom: 'Jamais dépisté', n: n(p => p.analyse.ia.statut === 'pas_de_bilan'), classe: 'gris' },
  ];
  const stades = STADES_G.map(s => ({
    nom: `${s.code} (${s.libelle})`,
    n: n(p => p.analyse.faits.dfg != null && stadeG(p.analyse.faits.dfg) === s.code),
    classe: ['G1', 'G2'].includes(s.code) ? 'faible' : s.code === 'G3a' ? 'moyen' : 'eleve',
  }));
  const parType = Object.entries(LIBELLES_ALERTES)
    .map(([type, nom]) => ({ nom, n: alertes.filter(a => a.type === type && a.statut === 'en_attente').length }))
    .sort((a, b) => b.n - a.n);

  return (
    <>
      {detail ? <h2 className="fg-detail-titre">Population suivie</h2> : <>
      <h1>Tableau de bord</h1>
      <p className="resume">Vue d'ensemble de la population suivie : dépistage, niveaux de risque et alertes.</p>

      {/* Chaque indicateur : une icône dans un carré à gauche, le chiffre et le libellé à droite */}
      <div className="indicateurs-pilotage">
        <div><i className="kpi-icone"><Icone nom="patients" taille={26} /></i><b>{patients.length}</b><span>patients suivis</span></div>
        <div><i className="kpi-icone"><Icone nom="activite" taille={26} /></i><b>{aRisque.length ? Math.round((aJour / aRisque.length) * 100) : 0} %</b><span>dépistés depuis moins d'un an</span><small>{aJour} sur {aRisque.length} diabétiques ou hypertendus</small></div>
        <div className="attention"><i className="kpi-icone"><Icone nom="cloche" taille={26} /></i><b>{compte('en_attente')}</b><span>alertes à décider</span></div>
        <div><i className="kpi-icone"><Icone nom="coche" taille={26} /></i><b>{compte('validee')}</b><span>alertes validées</span><small>{compte('rejetee')} rejetées</small></div>
      </div>
      </>}

      <div className="liste-grille">
      <div className="grille-pilotage">
        <section className="carte-pilotage">
          <h2>Niveau de risque</h2>
          <Barres lignes={risques} total={patients.length} />
        </section>
        <section className="carte-pilotage">
          <h2>Stade KDIGO du dernier DFG</h2>
          <Barres lignes={stades} total={patients.length} />
        </section>
        <section className="carte-pilotage large">
          <h2>Alertes en attente, par type</h2>
          <Barres lignes={parType} total={Math.max(...parType.map(t => t.n), 1)} />
        </section>
      </div>
      {urgences}
      </div>
    </>
  );
}

export function Journal({ patients, ouvrir }) {
  const decisions = patients
    .flatMap(p => p.alertes.filter(a => a.statut !== 'en_attente').map(a => ({ ...a, patient: p })))
    .sort((a, b) => new Date(b.decide_le ?? 0) - new Date(a.decide_le ?? 0));
  const date = d => (d ? new Date(d).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—');

  return (
    <>
      <h1>Journal des décisions</h1>
      <p className="resume">
        Chaque validation ou rejet d'alerte est enregistré par la base elle-même : date, heure et médecin.
        Le navigateur ne peut pas modifier ces informations.
      </p>
      {decisions.length === 0 && <p className="vide">Aucune décision pour l'instant. Validez ou rejetez une alerte dans une fiche patient.</p>}
      {decisions.length > 0 && (
        <div className="journal">
          <div className="journal-tete"><span>Date</span><span>Médecin</span><span>Patient</span><span>Alerte</span><span>Décision</span></div>
          {decisions.map(a => (
            <button key={a.id} className="journal-ligne" onClick={() => ouvrir(a.patient.id)}>
              <span>{date(a.decide_le)}</span>
              <span>{a.decide_par ?? '—'}</span>
              <strong>{a.patient.nom}</strong>
              <span className="journal-alerte">{LIBELLES_ALERTES[a.type] ?? a.type}<small>{a.message}</small></span>
              <span className={`decision ${a.statut}`}>{a.statut === 'validee' ? 'Validée' : 'Rejetée'}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
