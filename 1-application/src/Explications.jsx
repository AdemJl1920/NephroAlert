// Explications.jsx : trois onglets PROVISOIRES de l'espace médecin.
// Ils servent à comprendre et à démontrer le prototype (modèle, règles, données).
// Ils ne feront pas partie de l'outil final utilisé par le médecin.
import { useEffect, useState } from 'react';
import REGLES from './regles.json';
import { MODELE, probabilite } from './modeleIA';
import { supabase } from './supabase';
import './explications.css';

// ---------- Le bandeau affiché en haut de chaque onglet ----------
export function Bandeau() {
  return (
    <div className="bandeau-provisoire" role="note">
      <strong>Onglet provisoire, pour comprendre le prototype</strong>
      <p>
        Cette page sert seulement à expliquer et à démontrer comment Yaqadha fonctionne
        (données, modèle, règles). Elle ne fera pas partie de l'outil final du médecin.
      </p>
    </div>
  );
}

// ---------- Le modèle appliqué à une ligne de la cohorte Tawam ----------
const probaCohorte = r => probabilite({ age: r.age, homme: r.sexe === 'H' ? 1 : 0, diabete: r.diabete ? 1 : 0, hta: r.hta ? 1 : 0, dfg: Number(r.dfg) });
const pct = n => `${Math.round(n * 100)} %`;
export const virgule = n => String(n).replace('.', ',');

// Lit la table cohorte_tawam dans Supabase (RLS : seul le médecin peut la lire)
async function chargerCohorte() {
  const { data, error } = await supabase.from('cohorte_tawam').select('*').order('id');
  if (error) throw error;
  return data;
}

// Charge la cohorte (491 lignes) à l'ouverture de l'onglet
function useCohorte() {
  const [cohorte, setCohorte] = useState(null);
  const [erreur, setErreur] = useState('');
  useEffect(() => { chargerCohorte().then(setCohorte).catch(e => setErreur(e.message)); }, []);
  return { cohorte, erreur };
}

// Matrice de confusion : ce que l'alerte aurait fait au seuil choisi
function Matrice({ vp, fn, fp, vn }) {
  return (
    <div className="matrice">
      <div className="m-bon"><b>{vp}</b>malades repérés</div>
      <div className="m-grave"><b>{fn}</b>malades manqués</div>
      <div className="m-moyen"><b>{fp}</b>fausses alertes</div>
      <div className="m-neutre"><b>{vn}</b>bien laissés tranquilles</div>
    </div>
  );
}

// ---------- Onglet 1 : évaluation du modèle ----------
export function Evaluation() {
  const { cohorte, erreur } = useCohorte();
  const ch = MODELE.charls;
  const seuil = `${virgule(MODELE.seuilAlerte * 100)} %`;
  const NOMS = { age: ['Âge', 'par année'], homme: ['Sexe masculin', ''], diabete: ['Diabète', ''], hta: ['HTA', ''], dfg: ['DFG', 'par point'] };

  // Validation externe : TOUS les patients de Tawam, que le modèle n'a jamais vus (autre pays)
  let tawam = null;
  if (cohorte) {
    const t = cohorte.map(r => ({ p: probaCohorte(r), malade: r.mrc }));
    const malades = t.filter(x => x.malade), sains = t.filter(x => !x.malade);
    let paires = 0; // AUC = probabilité qu'un malade pris au hasard ait un risque plus haut qu'un non-malade
    for (const a of malades) for (const b of sains) paires += a.p > b.p ? 1 : a.p === b.p ? 0.5 : 0;
    const s = MODELE.seuilAlerte;
    const vp = malades.filter(x => x.p >= s).length, fp = sains.filter(x => x.p >= s).length;
    // Courbe ROC : on fait varier le seuil de 1 à 0
    const seuils = [...new Set(t.map(x => x.p))].sort((x, y) => y - x);
    const points = [[0, 0], ...seuils.map(x => [sains.filter(r => r.p >= x).length / sains.length, malades.filter(r => r.p >= x).length / malades.length])];
    tawam = { n: t.length, cas: malades.length, auc: paires / (malades.length * sains.length), vp, fn: malades.length - vp, fp, vn: sains.length - fp, points };
  }
  const X = v => 40 + v * 300, Y = v => 310 - v * 290;

  return (
    <>
      <Bandeau />
      <h1>Évaluation du modèle</h1>
      <p className="resume">
        Le modèle a appris sur la cohorte CHARLS (Chine), puis a été testé deux fois : sur des patients CHARLS mis de côté,
        et sur une autre population, la cohorte Tawam (Émirats), calculée ici en direct.
      </p>

      <div className="indicateurs">
        <div><b>{virgule(ch.aucValidationCroisee)}</b><span>AUC, validation croisée</span><small>CHARLS, 5 plis × 20 répétitions</small></div>
        <div><b>{virgule(ch.auc)}</b><span>AUC, test CHARLS</span><small>{ch.n} patients, IC 95 % {virgule(ch.aucIc95[0])} – {virgule(ch.aucIc95[1])}</small></div>
        <div><b>{tawam ? virgule(tawam.auc.toFixed(3)) : '…'}</b><span>AUC, validation externe</span><small>Tawam, calculée à l'instant</small></div>
        <div><b>{seuil}</b><span>Seuil d'alerte</span><small>taux moyen de MRC à 4 ans</small></div>
      </div>

      <div className="explic-grille">
        <section className="carte">
          <h2>Test sur CHARLS (Chine)</h2>
          <p className="vide">{ch.n} patients jamais vus à l'apprentissage, {ch.cas} MRC en 4 ans, au seuil de {seuil}</p>
          <Matrice vp={ch.vp} fn={ch.fn} fp={ch.fp} vn={ch.vn} />
          <p className="vide espace-haut">
            Sensibilité {pct(ch.vp / (ch.vp + ch.fn))}, spécificité {pct(ch.vn / (ch.vn + ch.fp))}. Résultats issus du script
            d'entraînement : les données individuelles CHARLS ne sont pas publiées dans l'application.
          </p>
        </section>

        <section className="carte">
          <h2>Validation externe sur Tawam (Émirats)</h2>
          {erreur && <p className="erreur">{erreur}</p>}
          {!tawam && !erreur && <p className="attente">Chargement des 491 patients…</p>}
          {tawam && (
            <>
              <p className="vide">{tawam.n} patients d'un autre pays, {tawam.cas} MRC (suivi ~8 ans), au seuil de {seuil}</p>
              <Matrice vp={tawam.vp} fn={tawam.fn} fp={tawam.fp} vn={tawam.vn} />
              <svg viewBox="0 0 360 350" className="roc" role="img" aria-label={`Courbe ROC sur Tawam, AUC ${tawam.auc.toFixed(3)}`}>
                <rect x="40" y="20" width="300" height="290" className="roc-fond" />
                <line x1={X(0)} y1={Y(0)} x2={X(1)} y2={Y(1)} className="roc-hasard" />
                <polyline points={tawam.points.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')} className="roc-courbe" />
                <circle cx={X(tawam.fp / (tawam.fp + tawam.vn))} cy={Y(tawam.vp / tawam.cas)} r="6" className="roc-seuil" />
                <text x={X(tawam.fp / (tawam.fp + tawam.vn)) + 10} y={Y(tawam.vp / tawam.cas) + 18} className="roc-texte-seuil">seuil {seuil}</text>
                <text x="190" y="340" textAnchor="middle" className="roc-axe">fausses alertes (1 − spécificité)</text>
                <text x="14" y="165" textAnchor="middle" transform="rotate(-90 14 165)" className="roc-axe">sensibilité</text>
              </svg>
            </>
          )}
        </section>
      </div>

      <section className="carte espace-haut">
        <h2>Ce que le modèle a appris</h2>
        <table>
          <thead><tr><th>Variable</th><th>Effet sur le risque (odds ratio)</th></tr></thead>
          <tbody>
            {Object.entries(MODELE.coefficients).map(([v, coef]) => (
              <tr key={v}><td>{NOMS[v][0]}</td><td>× {virgule(Math.exp(coef).toFixed(2))} {NOMS[v][1]}</td></tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

// ---------- Onglet 2 : les règles cliniques, lues dans regles.json ----------
const OPERATEURS = { equal: '=', lessThan: '<', greaterThan: '>', greaterThanInclusive: '≥', lessThanInclusive: '≤' };
const NIVEAUX = { primaire: 'sarcelle', secondaire: 'ambre', tertiaire: 'corail' };

// Traduit les conditions JSON en une phrase lisible : dfg < 60 ET (…)
function lireCondition(c) {
  if (c.all) return c.all.map(lireCondition).join(' ET ');
  if (c.any) return `(${c.any.map(lireCondition).join(' OU ')})`;
  // Une valeur peut être un autre fait (ex. le seuil propre au patient) : on affiche alors son nom
  const valeur = c.value?.fact ? c.value.fact : c.value === true ? 'vrai' : c.value === false ? 'faux' : String(c.value).replace('.', ',');
  return `${c.fact} ${OPERATEURS[c.operator] ?? c.operator} ${valeur}`;
}

// Combien de patients déclenchent chaque règle (les 2 règles de dépistage partagent le même type d'alerte)
function patientsConcernes(regle, patients) {
  return patients.filter(p => p.analyse.alertes.some(a => a.type === regle.event.type) &&
    (regle.event.type !== 'depistage_retard' || (regle.name === 'Dépistage jamais fait') === !p.analyse.faits.aUnBilan));
}

export function Regles({ patients }) {
  const [ouverte, setOuverte] = useState(null);
  return (
    <>
      <Bandeau />
      <h1>Règles cliniques</h1>
      <p className="resume">
        Les seuils vivent dans le fichier <code>regles.json</code>, lu par json-rules-engine. Le code n'en contient
        aucun : un médecin peut relire et ajuster une règle sans toucher au programme.
      </p>
      <div className="regles">
        {REGLES.map(r => {
          const qui = patientsConcernes(r, patients);
          return (
            <section key={r.name} className={`carte regle ${r.event.type === 'risque_ia' ? 'regle-ia' : ''}`}>
              <div className="regle-tete">
                <h2>{r.name}</h2>
                <span className={`puce ${NIVEAUX[r.niveau]}`}>Prévention {r.niveau}</span>
              </div>
              <code className="condition">{lireCondition(r.conditions)}</code>
              <p className="regle-qui">
                {qui.length === 0 ? 'Aucun patient ne déclenche cette règle.' : `${qui.length} patient${qui.length > 1 ? 's' : ''} : ${qui.map(p => p.nom).join(', ')}`}
              </p>
              <button className="lien" onClick={() => setOuverte(ouverte === r.name ? null : r.name)}>
                {ouverte === r.name ? 'Masquer le JSON' : 'Voir la règle en JSON'}
              </button>
              {ouverte === r.name && <pre className="json">{JSON.stringify({ name: r.name, conditions: r.conditions, event: r.event }, null, 2)}</pre>}
            </section>
          );
        })}
      </div>
    </>
  );
}

// ---------- Onglet 3 : la cohorte Tawam, les vraies données d'apprentissage ----------
export function Cohorte() {
  const { cohorte, erreur } = useCohorte();
  const [maladesSeuls, setMaladesSeuls] = useState(false);
  if (erreur) return <><Bandeau /><p className="erreur">{erreur}</p></>;
  if (!cohorte) return <><Bandeau /><p className="attente">Chargement des 491 patients…</p></>;

  const lignes = cohorte.filter(r => !maladesSeuls || r.mrc);
  const nbMrc = cohorte.filter(r => r.mrc).length;
  return (
    <>
      <Bandeau />
      <h1>Cohorte Tawam</h1>
      <p className="resume">
        {cohorte.length} vrais patients de l'hôpital Tawam (Émirats arabes unis), suivis ~8 ans, dont {nbMrc} ont
        développé une MRC. Source : Al-Shamsi et al., PLOS ONE 2018. Le modèle a appris sur CHARLS (Chine) :
        cette cohorte sert à vérifier qu'il marche aussi sur une autre population.
      </p>
      <div className="filtres">
        <label><input type="checkbox" checked={maladesSeuls} onChange={e => setMaladesSeuls(e.target.checked)} /> Seulement les cas de MRC</label>
        <span className="vide">{lignes.length} lignes</span>
      </div>
      <div className="carte tableau-defilant">
        <table>
          <thead><tr><th>N°</th><th>Sexe</th><th>Âge</th><th>Diabète</th><th>HTA</th><th>HbA1c</th><th>DFG</th><th>Systolique</th><th>Suivi (mois)</th><th>MRC</th><th>Risque prédit à 4 ans</th></tr></thead>
          <tbody>
            {lignes.map(r => (
              <tr key={r.id} className={r.mrc ? 'ligne-mrc' : ''}>
                <td>{r.id}</td><td>{r.sexe}</td><td>{r.age}</td><td>{r.diabete ? 'oui' : ''}</td><td>{r.hta ? 'oui' : ''}</td>
                <td>{r.hba1c ?? '—'}</td><td>{r.dfg}</td><td>{r.systolique}</td><td>{r.suivi_mois}</td>
                <td>{r.mrc ? 'oui' : ''}</td><td>{virgule((probaCohorte(r) * 100).toFixed(1))} %</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
