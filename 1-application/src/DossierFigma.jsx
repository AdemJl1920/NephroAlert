// DossierFigma.jsx : le dossier patient disposé comme l'écran « 04 · Dossier patient » de la maquette Figma.
// - EnteteDossier      : avatar, identité, pastilles (terrain + stade), boutons « Générer le courrier » et « Valider l'alerte »
// - IndicateursDossier : les quatre petites cartes DFGe / RAC / Créatinine / Tension avec leur tendance
// - HistoriqueMesures  : le tableau des bilans avec la pastille « Laboratoire »
// - CarteAlerteIA      : la carte blanche « Alerte IA » (score, barre du seuil, facteurs contributifs, Rejeter / Valider)
// Aucune donnée inventée : tout est calculé à partir du dossier.
import { useState } from 'react';
import { stadeG } from './clinique';
import { MODELE } from './modeleIA';
import { Avatar } from './Coquille';
import { Icone } from './Icones';
import './figma.css';

const virgule = n => String(n).replace('.', ',');
const LIBELLE_STATUT = { en_attente: ['En attente', 'ambre'], validee: ['Validée', 'vert'], rejetee: ['Rejetée', 'rose'] };

// L'alerte que la carte « Alerte IA » et le bouton de l'en-tête traitent :
// celle de l'IA si elle existe, sinon la première alerte en attente.
export function alertePrincipale(patient) {
  const attente = patient.alertes.filter(a => a.statut === 'en_attente');
  return attente.find(a => a.type === 'risque_ia') ?? attente[0]
    ?? [...patient.alertes].reverse().find(a => a.type === 'risque_ia') ?? null;
}

export function EnteteDossier({ patient, decider, versCourrier, exporter }) {
  const dfg = patient.analyse.faits.dfg;
  const depuis = patient.bilans[0]?.date_bilan
    ? new Date(patient.bilans[0].date_bilan).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : null;
  const alerte = alertePrincipale(patient);
  const [envoi, setEnvoi] = useState(false);
  const femme = patient.sexe === 'F';
  return (
    <header className="fg-carte fg-dossier-tete">
      <Avatar nom={patient.nom} couleur="teal" grand rond />
      <div className="fg-dossier-identite">
        <h1>{patient.nom}</h1>
        <p>{femme ? 'Femme' : 'Homme'} · {patient.age} ans{depuis ? ` · suivi${femme ? 'e' : ''} depuis ${depuis}` : ''}</p>
        <div className="fg-pastilles">
          {patient.diabete && <span className="fg-pastille lilas">Diabète</span>}
          {patient.hta && <span className="fg-pastille lilas">Hypertension</span>}
          {dfg != null && <span className="fg-pastille vert">Stade {stadeG(dfg).replace('G', '')}</span>}
        </div>
      </div>
      <div className="fg-dossier-actions">
        <button className="fg-bouton-contour" onClick={exporter} title="Exporter le dossier au format FHIR">FHIR</button>
        <button className="fg-bouton-contour" onClick={versCourrier}><Icone nom="journal" taille={16} /> Générer le courrier</button>
        <button className="fg-bouton-plein" disabled={!alerte || alerte.statut !== 'en_attente' || envoi}
          onClick={async () => { setEnvoi(true); await decider(alerte.id, 'validee'); setEnvoi(false); }}>
          <Icone nom="coche" taille={16} /> {alerte?.statut === 'validee' ? 'Alerte validée' : "Valider l'alerte"}
        </button>
      </div>
    </header>
  );
}

// Variation en % entre deux valeurs, arrondie
const variation = (avant, apres) => (avant ? Math.round(((apres - avant) / avant) * 100) : null);

export function IndicateursDossier({ patient }) {
  const { faits } = patient.analyse;
  const b = patient.bilans, dernier = b.at(-1), avant = b.at(-2);
  const cartes = [];

  // DFGe : la baisse depuis le bilan précédent
  if (dernier) {
    const v = avant ? variation(avant.dfg, dernier.dfg) : null;
    const mois = avant ? Math.max(1, Math.round((new Date(dernier.date_bilan) - new Date(avant.date_bilan)) / (30.4 * 864e5))) : null;
    cartes.push({ titre: 'DFGe', valeur: dernier.dfg, unite: 'mL/min',
      pastille: v == null ? ['Un seul bilan', 'gris'] : v < 0 ? [`Baisse de ${-v} % en ${mois} mois`, 'rose'] : [v === 0 ? 'Stable' : `Hausse de ${v} %`, 'vert'] });
    const vr = avant ? dernier.rac - avant.rac : null;
    cartes.push({ titre: 'RAC', valeur: dernier.rac, unite: 'mg/g',
      pastille: dernier.rac >= 30 ? [vr > 0 ? 'En hausse' : 'Au-dessus de 30', 'ambre'] : ['Normal', 'vert'] });
    const vc = avant ? variation(avant.creatinine, dernier.creatinine) : null;
    cartes.push({ titre: 'Créatinine', valeur: dernier.creatinine, unite: 'µmol/L',
      pastille: vc == null ? ['Un seul bilan', 'gris'] : vc > 10 ? ['En hausse', 'rose'] : vc > 0 ? ['Légère hausse', 'ambre'] : ['Stable', 'vert'] });
  }
  // Tension : moyenne des auto-mesures comparée à la cible du patient
  if (faits.systoliqueMoyenne != null) {
    const haute = faits.systoliqueMoyenne > faits.seuilSystolique || faits.diastoliqueMoyenne > faits.seuilDiastolique;
    cartes.push({ titre: 'Tension', valeur: `${faits.systoliqueMoyenne}/${faits.diastoliqueMoyenne}`, unite: 'mmHg',
      pastille: haute ? ['Au-dessus de la cible', 'rose'] : ['Dans la cible', 'vert'] });
  }
  if (cartes.length === 0) return null;

  return (
    <div className="fg-mini-kpis">
      {cartes.map(c => (
        <div key={c.titre} className="fg-carte fg-mini">
          <span className="fg-gris">{c.titre}</span>
          <p><b>{c.valeur}</b> <small>{c.unite}</small></p>
          <span className={`fg-pastille ${c.pastille[1]}`}>{c.pastille[0]}</span>
        </div>
      ))}
    </div>
  );
}

export function HistoriqueMesures({ bilans }) {
  if (bilans.length === 0) return null;
  const avecHba1c = bilans.some(b => b.hba1c != null);
  return (
    <section className="fg-historique">
      <h2>Historique des mesures</h2>
      <table>
        <thead><tr><th>Date</th><th>Créatinine</th><th>DFGe</th><th>RAC</th>{avecHba1c && <th>HbA1c</th>}<th>Source</th></tr></thead>
        <tbody>
          {[...bilans].reverse().map(b => (
            <tr key={b.id}>
              <td>{new Date(b.date_bilan).toLocaleDateString('fr-FR')}</td>
              <td>{b.creatinine != null ? `${b.creatinine} µmol/L` : '—'}</td>
              <td>{b.dfg}</td>
              <td>{b.rac} mg/g</td>
              {avecHba1c && <td>{b.hba1c != null ? `${virgule(b.hba1c)} %` : '—'}</td>}
              <td><span className="fg-pastille lilas">Laboratoire</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// La carte « Alerte IA » : remplace le bloc violet quand le modèle s'applique.
// enPlus : ce qui s'affiche en dessous (KFRE quand la MRC est déjà là, message sans bilan…)
export function CarteAlerteIA({ patient, decider, enPlus }) {
  const { score, ia } = patient.analyse;
  const alerte = alertePrincipale(patient);
  const [envoi, setEnvoi] = useState(false);
  const statut = alerte ? LIBELLE_STATUT[alerte.statut] : ['Aucune alerte', 'vert'];
  const seuil = MODELE.seuilAlerte * 100;
  const maxBarre = Math.max(10, Math.ceil((score ?? 0) / 5) * 5); // la barre va de 0 à 10 %, ou plus si besoin

  // Facteurs : la part de chaque variable dans l'écart au patient moyen (en %)
  const total = ia.statut === 'calcule' ? ia.contributions.reduce((s, c) => s + Math.abs(c.effet), 0) || 1 : 1;
  const facteurs = ia.statut === 'calcule'
    ? ia.contributions.map(c => ({ ...c, part: Math.round((Math.abs(c.effet) / total) * 100) })).filter(c => c.part > 0)
    : [];

  async function choisir(s) { setEnvoi(true); await decider(alerte.id, s); setEnvoi(false); }

  return (
    <section className="fg-alerte-ia">
      <div className="fg-carte-tete">
        <h2>Alerte IA</h2>
        <span className={`fg-pastille ${statut[1]}`}>{statut[0]}</span>
      </div>

      {score !== null ? (
        <>
          <p className="fg-grand-score">{virgule(score)} %</p>
          <p className="fg-gris">Risque de MRC à 4 ans · seuil d'alerte : {seuil} %</p>
          <div className="fg-barre-seuil" role="img" aria-label={`Risque ${virgule(score)} %, seuil ${seuil} %`}>
            <span className="rempli" style={{ width: `${Math.min(score / maxBarre, 1) * 100}%` }} />
            <span className="repere" style={{ left: `${(seuil / maxBarre) * 100}%` }} />
          </div>
          <div className="fg-barre-echelle"><span>0 %</span><b style={{ left: `${(seuil / maxBarre) * 100}%` }}>Seuil {seuil} %</b><span>{maxBarre} %</span></div>
        </>
      ) : (
        <p className="fg-grand-score petit">{ia.statut === 'mrc_presente' ? 'MRC présente' : 'Pas de bilan'}</p>
      )}

      {facteurs.length > 0 && (
        <div className="fg-facteurs">
          <h3>Facteurs contributifs</h3>
          {facteurs.map(f => (
            <div key={f.variable} className="fg-facteur">
              <span>{f.texte}</span><b className={f.effet >= 0 ? 'hausse' : 'baisse'}>{f.effet >= 0 ? '+' : '−'}{f.part} %</b>
              <span className="fg-piste"><span className={f.effet >= 0 ? 'hausse' : 'baisse'} style={{ width: `${f.part}%` }} /></span>
            </div>
          ))}
          <small className="fg-gris">Part de chaque variable dans l'écart au patient moyen de CHARLS ; « − » fait baisser le risque.</small>
        </div>
      )}

      {enPlus}

      <p className="fg-info"><Icone nom="utilisateur" taille={16} /> Aide à la décision : la validation finale revient au médecin.</p>
      {alerte?.statut === 'en_attente' && (
        <div className="fg-deux-boutons">
          <button className="fg-bouton-contour neutre" disabled={envoi} onClick={() => choisir('rejetee')}>✕ Rejeter</button>
          <button className="fg-bouton-plein" disabled={envoi} onClick={() => choisir('validee')}><Icone nom="coche" taille={16} /> Valider</button>
        </div>
      )}
    </section>
  );
}
