// TableauFigma.jsx : le haut du tableau de bord médecin, disposé exactement comme la maquette Figma
// « Yaqadha — Dashboard médecin » :
//   1. quatre indicateurs colorés (patients suivis, alertes IA à valider, mesures du jour, risque élevé)
//   2. à gauche, la carte du patient le plus prioritaire (anneaux DFGe / RAC / risque IA + activités récentes)
//      à droite, la courbe « Évolution du DFGe moyen » puis les trois alertes IA à valider
//   3. la rangée « Patients prioritaires »
// Toutes les valeurs viennent des vrais dossiers (aucun chiffre inventé).
import { useState } from 'react';
import { stadeG } from './clinique';
import { Avatar, couleurDe } from './Coquille';
import { Icone } from './Icones';
import './figma.css';

const REIN = 'M9 3C5 3 3 6.5 3 11s2 9 6 9c2.5 0 4-1.5 4-3.5 0-2-1.5-2.5-1.5-4.5S13 9.5 13 7.5C13 5 11.5 3 9 3z';
const virgule = n => String(n).replace('.', ',');
const enAttente = p => p.alertes.filter(a => a.statut === 'en_attente');
// « Amel Sassi » -> « Amel S. », comme dans la maquette
const nomCourt = nom => { const [p, ...r] = nom.split(' '); return r.length ? `${p} ${r.at(-1)[0]}.` : p; };
const stadeCourt = dfg => (dfg == null ? '—' : stadeG(dfg).replace('G', ''));

// « il y a 12 min », « il y a 3 h », « il y a 2 j »
function ilYa(date, maintenant) {
  const min = Math.max(0, Math.round((maintenant - new Date(date)) / 60000));
  if (min < 60) return `il y a ${min} min`;
  if (min < 60 * 24) return `il y a ${Math.round(min / 60)} h`;
  return `il y a ${Math.round(min / 1440)} j`;
}

// Le niveau affiché en pastille, comme dans la maquette (Élevé en rose, Modéré en ambre)
function niveauDe(p) {
  if (p.analyse.ia.statut === 'mrc_presente') return ['MRC présente', 'rose'];
  if (p.analyse.niveau === 'eleve') return ['Élevé', 'rose'];
  if (p.analyse.niveau === 'moyen') return ['Modéré', 'ambre'];
  return ['Faible', 'vert'];
}

// Un anneau : la valeur au centre, l'arc proportionnel à « part » (0 à 1)
function Anneau({ valeur, part, couleur, libelle }) {
  const r = 26, c = 2 * Math.PI * r;
  return (
    <div className="fg-anneau">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r={r} className="fond" />
        <circle cx="32" cy="32" r={r} className={`arc ${couleur}`} strokeDasharray={`${c * Math.min(Math.max(part, 0), 1)} ${c}`} />
      </svg>
      <b>{valeur}</b>
      <span>{libelle}</span>
    </div>
  );
}

// La carte du patient le plus prioritaire
function CartePatient({ p, activites, ouvrir }) {
  const { faits, score, ia } = p.analyse;
  const depuis = p.bilans[0]?.date_bilan?.slice(0, 4);
  const attente = enAttente(p).length > 0;
  return (
    <section className="fg-carte fg-patient">
      <button className="fg-avatar-anneau" onClick={() => ouvrir(p.id)} aria-label={`Ouvrir le dossier de ${p.nom}`}>
        <Avatar nom={p.nom} couleur="teal" rond grand />
      </button>
      <h3>{p.nom}</h3>
      <p className="fg-gris">{p.age} ans{depuis ? ` · suivi${p.sexe === 'F' ? 'e' : ''} depuis ${depuis}` : ''}</p>
      <span className={`fg-pastille ${attente ? 'ambre' : 'vert'}`}>{attente ? 'Alerte en attente de validation' : 'Aucune alerte en attente'}</span>
      <div className="fg-anneaux">
        <Anneau valeur={faits.dfg ?? '—'} part={(faits.dfg ?? 0) / 120} couleur="teal" libelle="DFGe" />
        <Anneau valeur={faits.rac ?? '—'} part={(faits.rac ?? 0) / 300} couleur="violet" libelle="RAC" />
        <Anneau valeur={score !== null ? `${virgule(Math.round(score))} %` : ia.statut === 'mrc_presente' ? 'MRC' : '—'}
          part={score !== null ? score / 10 : 1} couleur="violet" libelle="Risque IA" />
      </div>
      <div className="fg-activites">
        <h4>Activités récentes</h4>
        {activites.length === 0 && <p className="fg-gris">Aucune activité récente.</p>}
        <ul>
          {activites.map(a => (
            <li key={a.cle}>
              <i className="fg-carre violet"><Icone nom={a.icone} taille={18} /></i>
              <span><b>{a.titre}</b><small>{a.qui} · {a.quand}</small></span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// La courbe « Évolution du DFGe moyen » : chaque mois, la moyenne du dernier DFG connu de chaque patient,
// et le nombre de patients sous 60 à ce moment-là (axe de droite).
function CourbeDfg({ patients, maintenant }) {
  const [mois, setMois] = useState(12);
  const fins = Array.from({ length: mois }, (_, i) => {
    const d = new Date(maintenant.getFullYear(), maintenant.getMonth() - (mois - 1 - i) + 1, 0);
    return d;
  });
  const points = fins.map(fin => {
    const derniers = patients
      .map(p => p.bilans.filter(b => new Date(b.date_bilan) <= fin).at(-1)?.dfg)
      .filter(v => v != null);
    return {
      fin,
      moyen: derniers.length ? derniers.reduce((s, v) => s + v, 0) / derniers.length : null,
      sous60: derniers.filter(v => v < 60).length,
    };
  });
  const L = 760, H = 230, g = 40, d = 40, h = 16, b = 30;
  const x = i => g + (i * (L - g - d)) / Math.max(points.length - 1, 1);
  const y = v => h + ((100 - v) / 90) * (H - h - b); // DFG de 10 à 100
  const maxN = Math.max(4, ...points.map(p => p.sous60));
  const y2 = n => h + (1 - n / maxN) * (H - h - b);
  const lisse = (pts) => pts.map((pt, i) => (i === 0 ? `M${pt[0]},${pt[1]}` : (() => {
    const [x0, y0] = pts[i - 1]; const cx = (x0 + pt[0]) / 2;
    return `C${cx},${y0} ${cx},${pt[1]} ${pt[0]},${pt[1]}`;
  })())).join(' ');
  const avecDfg = points.map((p, i) => [p, i]).filter(([p]) => p.moyen != null);
  const traceDfg = lisse(avecDfg.map(([p, i]) => [x(i), y(p.moyen)]));
  const traceN = lisse(points.map((p, i) => [x(i), y2(p.sous60)]));
  const dernier = avecDfg.at(-1);
  const nomMois = f => f.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '');

  return (
    <section className="fg-carte fg-courbe">
      <div className="fg-carte-tete">
        <h3>Évolution du DFGe moyen</h3>
        <div className="fg-legende">
          <span><i className="teal" />DFGe moyen</span>
          <span><i className="violet" />Patients sous 60</span>
          <select value={mois} onChange={e => setMois(Number(e.target.value))} aria-label="Période">
            <option value={6}>6 derniers mois</option>
            <option value={12}>12 derniers mois</option>
          </select>
        </div>
      </div>
      <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label="Évolution du DFGe moyen et du nombre de patients sous 60">
        {[10, 30, 50, 70, 90].map(v => (
          <g key={v}>
            <line x1={g} x2={L - d} y1={y(v)} y2={y(v)} className="fg-grille" />
            <text x={g - 10} y={y(v) + 4} textAnchor="end" className="fg-axe">{v}</text>
          </g>
        ))}
        {[0, maxN].map(n => <text key={n} x={L - d + 10} y={y2(n) + 4} className="fg-axe">{n}</text>)}
        <path d={traceN} className="fg-trace violet" />
        <path d={traceDfg} className="fg-trace teal" />
        {dernier && (
          <g>
            <line x1={x(dernier[1])} x2={x(dernier[1])} y1={h} y2={H - b} className="fg-repere" />
            <circle cx={x(dernier[1])} cy={y(dernier[0].moyen)} r="6" className="fg-point" />
            <g transform={`translate(${Math.min(x(dernier[1]) - 150, L - d - 150)} ${h + 4})`}>
              <rect width="140" height="62" rx="10" className="fg-bulle" />
              <text x="12" y="20" className="fg-bulle-titre">{nomMois(dernier[0].fin)} {dernier[0].fin.getFullYear()}</text>
              <circle cx="16" cy="36" r="4" className="fg-puce teal" /><text x="26" y="40" className="fg-bulle-texte">{Math.round(dernier[0].moyen)} mL/min</text>
              <circle cx="16" cy="52" r="4" className="fg-puce violet" /><text x="26" y="56" className="fg-bulle-texte">{dernier[0].sous60} sous 60</text>
            </g>
          </g>
        )}
        {points.map((p, i) => <text key={i} x={x(i)} y={H - 8} textAnchor="middle" className="fg-axe">{nomMois(p.fin)}</text>)}
      </svg>
    </section>
  );
}

// Une alerte IA à valider : patient, risque, motif, niveau, bouton Valider
function CarteAlerte({ a, decider, ouvrir }) {
  const p = a.patient;
  const [niveau, couleur] = niveauDe(p);
  const [envoi, setEnvoi] = useState(false);
  const risque = p.analyse.score !== null ? `${virgule(p.analyse.score)} %` : 'MRC présente';
  return (
    <article className="fg-carte fg-alerte">
      <div className="fg-alerte-tete">
        <button className="fg-lien-patient" onClick={() => ouvrir(p.id)}>
          <small>Patient · {p.age} ans</small>
          <b>{p.nom}</b>
        </button>
        <i className={`fg-carre-plein ${couleurDe(p.id)}`} aria-hidden="true">
          <svg viewBox="0 0 16 23" width="18" height="22"><path d={REIN} fill="currentColor" /></svg>
        </i>
      </div>
      <p className="fg-risque">Risque IA : {risque}</p>
      <p className="fg-motif">{a.message}</p>
      <div className="fg-alerte-pied">
        <span className={`fg-pastille ${couleur}`}>{niveau}</span>
        <button className="fg-valider" disabled={envoi} onClick={async () => { setEnvoi(true); await decider(a.id, 'validee'); }}>
          {envoi ? '…' : 'Valider'}
        </button>
      </div>
    </article>
  );
}

export function TableauFigma({ patients, ouvrir, decider, voirAlertes, voirPatients }) {
  const maintenant = new Date();
  const debutJour = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate());
  const aValider = patients.flatMap(p => enAttente(p).map(a => ({ ...a, patient: p })));
  const mesuresDuJour = patients.reduce((n, p) => n + p.mesures.filter(m => new Date(m.date_mesure) >= debutJour).length, 0);
  const eleves = patients.filter(p => p.analyse.ia.statut === 'calcule' && p.analyse.niveau === 'eleve').length;

  // Le patient mis en avant : le premier de la liste triée par priorité, de préférence avec une alerte en attente
  const focus = patients.find(p => enAttente(p).length > 0) ?? patients[0];

  // Activités récentes de toute la patientèle : alertes, bilans, mesures, du plus récent au plus ancien
  const activites = patients.flatMap(p => [
    ...p.alertes.map(a => ({
      cle: `a-${a.id}`, date: a.decide_le ?? a.created_at, icone: 'cloche', qui: p.nom,
      titre: a.statut === 'validee' ? 'Alerte IA validée' : a.statut === 'rejetee' ? 'Alerte IA rejetée' : 'Nouvelle alerte IA',
    })),
    ...p.bilans.map(b => ({ cle: `b-${b.id}`, date: b.created_at ?? b.date_bilan, icone: 'activite', qui: p.nom, titre: 'Nouvelle créatinine reçue' })),
    ...p.mesures.map(m => ({
      cle: `m-${m.id}`, date: m.date_mesure, icone: 'activite', qui: p.nom,
      titre: m.systolique ? 'Tension artérielle ajoutée' : m.glycemie ? 'Glycémie ajoutée' : 'Mesure ajoutée',
    })),
  ]).filter(a => a.date && new Date(a.date) <= maintenant)
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    // Une seule ligne par patient et par type d'activité : la liste reste variée
    .filter((a, i, liste) => liste.findIndex(x => x.qui === a.qui && x.titre === a.titre) === i)
    .slice(0, 4)
    .map(a => ({ ...a, quand: ilYa(a.date, maintenant) }));

  // Les alertes à valider : celles de l'IA d'abord, puis les patients au risque le plus haut
  const cartes = [...aValider]
    .sort((a, b) => (b.type === 'risque_ia') - (a.type === 'risque_ia') || (b.patient.analyse.ordre - a.patient.analyse.ordre))
    .filter((a, i, liste) => liste.findIndex(x => x.patient.id === a.patient.id) === i)
    .slice(0, 3);

  const prioritaires = patients.slice(0, 5);

  return (
    <div className="fg-tableau">
      <div className="fg-kpis">
        <div className="fg-kpi teal"><i><Icone nom="patients" taille={26} /></i><span>Patients suivis</span><b>{patients.length}</b></div>
        <div className="fg-kpi violet"><i><Icone nom="cloche" taille={26} /></i><span>Alertes IA à valider</span><b>{aValider.length}</b></div>
        <div className="fg-kpi vert"><i><Icone nom="activite" taille={26} /></i><span>Mesures du jour</span><b>{mesuresDuJour}</b></div>
        <div className="fg-kpi lilas"><i><Icone nom="alerte" taille={26} /></i><span>Risque élevé (≥ 4 %)</span><b>{eleves}</b></div>
      </div>

      <div className="fg-milieu">
        {focus && <CartePatient p={focus} activites={activites} ouvrir={ouvrir} />}
        <div className="fg-droite">
          <CourbeDfg patients={patients} maintenant={maintenant} />
          <div className="fg-section-tete">
            <h2>Alertes IA à valider</h2>
            <button className="fg-lien" onClick={voirAlertes}>Voir toutes les alertes</button>
          </div>
          {cartes.length === 0 && <p className="fg-gris">Aucune alerte en attente de validation.</p>}
          <div className="fg-alertes">
            {cartes.map(a => <CarteAlerte key={a.id} a={a} decider={decider} ouvrir={ouvrir} />)}
          </div>
        </div>
      </div>

      <div className="fg-section-tete">
        <h2>Patients prioritaires</h2>
        <button className="fg-voir-tout" onClick={voirPatients}>Voir tout <Icone nom="droite" taille={16} /></button>
      </div>
      <div className="fg-prioritaires">
        {prioritaires.map(p => (
          <button key={p.id} className="fg-carte fg-prioritaire" onClick={() => ouvrir(p.id)}>
            <Avatar nom={p.nom} couleur={couleurDe(p.id)} />
            <span><b>{nomCourt(p.nom)}</b><small className={couleurDe(p.id)}>DFGe {p.analyse.faits.dfg ?? '—'} · stade {stadeCourt(p.analyse.faits.dfg)}</small></span>
          </button>
        ))}
      </div>
    </div>
  );
}
