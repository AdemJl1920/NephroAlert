// Onglet « Cohorte CHARLS » : LOCAL UNIQUEMENT.
// Medecin.jsx ne le charge qu'avec `npm run dev` (import.meta.env.DEV).
// Dans `npm run build` (la version en ligne), ce fichier et charlsResume.json
// ne sont pas inclus du tout : rien de CHARLS ne part sur Vercel.
import { Bandeau, virgule } from './Explications';
import RESUME from './charlsResume.json';

// ---------- Onglet 4 : la cohorte CHARLS, sur laquelle le modèle a appris ----------
// Résultats AGRÉGÉS seulement (calculés par resume_charls.py) : les conditions de CHARLS
// interdisent de redistribuer les données individuelles.
function Barres({ titre, lignes, max }) {
  return (
    <section className="carte">
      <h2>{titre}</h2>
      <div className="barres">
        {lignes.map(l => (
          <div key={l.groupe} className="barre-ligne">
            <span className="barre-nom">{l.groupe}</span>
            <span className="barre-piste"><span style={{ width: `${(l.taux / max) * 100}%` }} /></span>
            <b>{virgule(l.taux)} %</b>
            <small>{l.cas} / {l.n}</small>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function CohorteCharls() {
  const { flux, caracteristiques: c, etalonnage, mesures } = RESUME;
  const maxEtal = Math.max(...etalonnage.flatMap(e => [e.predit, e.observe]));
  return (
    <>
      <Bandeau />
      <h1>Cohorte CHARLS</h1>
      <p className="resume">
        China Health and Retirement Longitudinal Study (Université de Pékin) : des adultes chinois de 45 ans et plus,
        avec une prise de sang en 2011 puis en 2015. C'est sur eux que le modèle a appris. Seuls des résultats agrégés
        sont affichés : les conditions d'utilisation de CHARLS interdisent de publier les données individuelles.
      </p>

      <section className="carte">
        <h2>Qui a été retenu</h2>
        <ol className="flux">
          {flux.map((f, i) => (
            <li key={f.etape} className={i === flux.length - 1 ? 'flux-final' : ''}>
              <b>{f.n.toLocaleString('fr-FR')}</b><span>{f.etape}</span>
            </li>
          ))}
        </ol>
        <p className="vide espace-haut">
          {RESUME.exclus_mrc_2011} personnes avaient déjà une MRC en 2011 et ont été écartées : le modèle prédit l'apparition
          de la maladie. La créatinine médiane des mêmes personnes passe de {virgule(mesures.creatinine_2011)} à{' '}
          {virgule(mesures.creatinine_2015)} mg/dL : les deux prises de sang sont comparables.
        </p>
      </section>

      <div className="indicateurs espace-haut">
        <div><b>{virgule(c.age_moyen)} ans</b><span>Âge moyen</span><small>écart-type {virgule(c.age_et)} ans</small></div>
        <div><b>{virgule(c.hommes)} %</b><span>Hommes</span><small>sur {flux[3].n.toLocaleString('fr-FR')} personnes suivies</small></div>
        <div><b>{virgule(c.diabete)} %</b><span>Diabète</span><small>déclaré, HbA1c ≥ 6,5 % ou glycémie à jeun ≥ 126</small></div>
        <div><b>{virgule(c.hta)} %</b><span>HTA</span><small>déclarée ou tension mesurée ≥ 140/90</small></div>
      </div>

      <div className="explic-grille">
        <Barres titre="MRC en 4 ans selon le DFG de départ" lignes={RESUME.par_dfg} max={30} />
        <Barres titre="MRC en 4 ans selon l'âge" lignes={RESUME.par_age} max={30} />
        <Barres titre="MRC en 4 ans selon le terrain" lignes={RESUME.par_terrain} max={30} />

        <section className="carte">
          <h2>Le modèle prédit-il le bon niveau de risque ?</h2>
          <p className="vide">Patients de test répartis en 5 groupes, du risque prédit le plus bas au plus haut</p>
          <div className="etalonnage">
            {etalonnage.map(e => (
              <div key={e.groupe} className="etal-groupe">
                <div className="etal-barres">
                  <span className="etal-predit" style={{ height: `${(e.predit / maxEtal) * 100}%` }} title={`Prédit ${e.predit} %`} />
                  <span className="etal-observe" style={{ height: `${(e.observe / maxEtal) * 100}%` }} title={`Observé ${e.observe} %`} />
                </div>
                <small>{virgule(e.predit)} / {virgule(e.observe)} %</small>
              </div>
            ))}
          </div>
          <p className="legende"><i className="etal-predit" /> risque prédit <i className="etal-observe" /> MRC observées</p>
        </section>
      </div>
    </>
  );
}
