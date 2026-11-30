// Outils.jsx : les outils cliniques de la fiche patient
// - Tableau KDIGO (stade G × stade A)
// - KFRE : risque de dialyse à 2 et 5 ans quand la MRC est déjà là
// - Simulateur « Et si ? » sur le modèle d'IA
// - Synthèse du dossier et courrier au néphrologue, construits à partir des données (sans IA générative)
import { useState } from 'react';
import { STADES_G, STADES_A, stadeG, stadeA, niveauKdigo, NIVEAUX_KDIGO, kfre, pourcent } from './clinique';
import { probabilite, MODELE } from './modeleIA';
import { syntheseDossier, courrierNephro } from './redaction';
import { pageCourrier } from './courrierPdf';
import { envoyerRappels } from './donnees';
import './outils.css';

// ---------- 1. Le tableau KDIGO ----------
export function TableauKdigo({ dfg, rac }) {
  if (dfg == null || rac == null) return null;
  const g = stadeG(dfg), a = stadeA(rac), n = niveauKdigo(g, a);
  return (
    <section className="kdigo">
      <h2>Classification KDIGO</h2>
      <p className="kdigo-resume">
        Stade <b>{g} {a}</b> : <span className={`kdigo-mot n${n}`}>{NIVEAUX_KDIGO[n].toLowerCase()}</span>
        <small> (DFG {dfg}, RAC {rac} mg/g)</small>
      </p>
      <table className="kdigo-grille">
        <thead>
          <tr><th></th>{STADES_A.map(s => <th key={s.code}>{s.code}<small>{s.libelle}</small></th>)}</tr>
        </thead>
        <tbody>
          {STADES_G.map(sg => (
            <tr key={sg.code}>
              <th>{sg.code}<small>{sg.libelle}</small></th>
              {STADES_A.map(sa => (
                <td key={sa.code} className={`n${niveauKdigo(sg.code, sa.code)} ${sg.code === g && sa.code === a ? 'ici' : ''}`}>
                  {sg.code === g && sa.code === a ? 'Patient' : ''}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="note">Lignes : DFG (mL/min/1,73 m²). Colonnes : albuminurie (RAC, mg/g). Couleur : risque de progression selon KDIGO 2012.</p>
    </section>
  );
}

// ---------- 2. KFRE : quand le modèle d'IA ne s'applique plus ----------
export function CarteKfre({ patient, dfg, rac }) {
  const r = kfre(patient.age, patient.sexe, dfg, rac);
  if (!r) return null;
  return (
    <div className="kfre">
      <p>Risque d'insuffisance rénale terminale (dialyse ou greffe), équation KFRE de Tangri :</p>
      <div className="kfre-chiffres">
        <div><b>{pourcent(r.deuxAns)}</b><span>à 2 ans</span></div>
        <div><b>{pourcent(r.cinqAns)}</b><span>à 5 ans</span></div>
      </div>
      <small>
        {r.cinqAns >= 0.05
          ? 'Au-dessus de 5 % à 5 ans : adresser au néphrologue (critère NICE NG203).'
          : 'Sous 5 % à 5 ans : suivi en médecine générale, avis néphrologique selon l\'évolution.'}
      </small>
    </div>
  );
}

// ---------- 3. Simulateur « Et si ? » ----------
// On part des valeurs du patient et on en change une : le modèle recalcule le risque en direct.
export function Simulateur({ patient, dfg }) {
  const depart = { age: patient.age, homme: patient.sexe === 'H' ? 1 : 0, diabete: patient.diabete ? 1 : 0, hta: patient.hta ? 1 : 0, dfg };
  const [x, setX] = useState(depart);
  const pDepart = probabilite(depart), p = probabilite(x);
  const ecart = p - pDepart;
  const changer = (cle, valeur) => setX({ ...x, [cle]: valeur });
  // Même code couleur que la jauge : rouge au-dessus du seuil d'alerte, orange en vigilance
  const couleur = q => (q >= MODELE.seuilAlerte ? 'haut' : q >= MODELE.seuilVigilance ? 'moyen' : '');

  return (
    <section className="simulateur">
      <h2>Et si ? Simulation du risque</h2>
      <p className="vide">Changez une valeur : le modèle recalcule le risque de MRC à 4 ans.</p>

      <label>
        <span>Âge <b>{x.age} ans</b>{x.age > depart.age && <small> (dans {x.age - depart.age} ans)</small>}</span>
        <input type="range" min={depart.age} max={depart.age + 15} value={x.age} onChange={e => changer('age', Number(e.target.value))} />
      </label>
      <label>
        <span>DFG <b>{x.dfg}</b></span>
        <input type="range" min="60" max="120" value={x.dfg} onChange={e => changer('dfg', Number(e.target.value))} />
      </label>
      <div className="bascules">
        <button type="button" className={x.diabete ? 'active' : ''} onClick={() => changer('diabete', 1 - x.diabete)}>Diabète {x.diabete ? 'oui' : 'non'}</button>
        <button type="button" className={x.hta ? 'active' : ''} onClick={() => changer('hta', 1 - x.hta)}>HTA {x.hta ? 'oui' : 'non'}</button>
        <button type="button" onClick={() => setX(depart)}>Revenir au patient</button>
      </div>

      <div className="sim-resultat">
        <div className={couleur(pDepart)}><small>Aujourd'hui</small><b>{pourcent(pDepart)}</b></div>
        <span>→</span>
        <div className={couleur(p)}><small>Simulé</small><b>{pourcent(p)}</b></div>
        <em className={ecart > 0.0005 ? 'hausse' : ecart < -0.0005 ? 'baisse' : ''}>
          {Math.abs(ecart) < 0.0005 ? 'inchangé' : `${ecart > 0 ? '+' : '−'}${pourcent(Math.abs(ecart)).replace(' %', '')} point${Math.abs(ecart) >= 0.02 ? 's' : ''}`}
        </em>
      </div>
      <p className="note">Le modèle sait seulement si le patient a un diabète ou une HTA, pas s'ils sont bien équilibrés. Le DFG est le levier le plus fort : le protéger, c'est baisser le risque.</p>
    </section>
  );
}

// ---------- 4. Synthèse du dossier ----------
// Pas d'IA générative : chaque phrase vient d'une valeur du dossier ou d'un seuil KDIGO.
export function SyntheseDossier({ patient }) {
  const { donnees, pourquoi, points } = syntheseDossier(patient);
  return (
    <section className="synthese">
      <h2>Synthèse du dossier</h2>
      <h3>Ce que montrent les données</h3>
      <ul>{donnees.map(t => <li key={t}>{t}</li>)}</ul>
      <h3>Pourquoi ce niveau de risque</h3>
      <ul>{pourquoi.map(t => <li key={t}>{t}</li>)}</ul>
      <h3>Points à discuter</h3>
      <ul className="points">{points.map(t => <li key={t}>{t}</li>)}</ul>
      <small>Construite à partir des valeurs du dossier et des seuils KDIGO, sans IA générative. La décision appartient au médecin.</small>
    </section>
  );
}

// ---------- 5. Courrier au néphrologue ----------
// Le texte de la lettre est rempli avec les valeurs du dossier : le même à chaque fois.
// Le médecin peut le modifier ; « Imprimer / PDF » le met en page avec l'annexe clinique.
const MEDECIN = 'Dr. Démo';

export function CourrierNephro({ patient }) {
  const [texte, setTexte] = useState('');

  // Impression dans un cadre invisible : pas de nouvel onglet, le navigateur propose « Enregistrer en PDF »
  function imprimer() {
    const { annexe } = courrierNephro(patient);
    const cadre = document.createElement('iframe');
    cadre.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    cadre.srcdoc = pageCourrier({ corps: texte, annexe, nomPatient: patient.nom, medecin: MEDECIN });
    cadre.onload = () => {
      cadre.contentWindow.focus();
      cadre.contentWindow.print();
      setTimeout(() => cadre.remove(), 60000);
    };
    document.body.appendChild(cadre);
  }

  return (
    <section className="courrier">
      <h2>Courrier au néphrologue</h2>
      {!texte && <p className="vide">Une lettre d'adressage préremplie avec les bilans, le stade KDIGO, le risque et le motif. Vous la relisez, puis l'imprimez avec son annexe clinique.</p>}
      {texte && <textarea value={texte} onChange={e => setTexte(e.target.value)} rows={14} />}
      <div className="actions">
        {!texte && <button className="plein" onClick={() => setTexte(courrierNephro(patient).corps)}>Préparer le courrier</button>}
        {texte && <button onClick={() => setTexte(courrierNephro(patient).corps)}>Revenir au texte d'origine</button>}
        {texte && <button className="plein" onClick={imprimer}>Imprimer / PDF</button>}
      </div>
    </section>
  );
}

// ---------- 6. Message au patient ----------
// Le médecin écrit un message libre ; le patient le reçoit en direct dans son application
// (ou par SMS simulé s'il n'a pas de compte).
export function MessagePatient({ patient, rafraichir }) {
  const [texte, setTexte] = useState('');
  const [etat, setEtat] = useState({ envoi: false, info: '', erreur: '' });
  const canal = patient.user_id ? 'application' : 'sms';
  const envoyes = patient.rappels.filter(r => r.type === 'message').slice(0, 3);

  async function envoyer(e) {
    e.preventDefault();
    setEtat({ envoi: true, info: '', erreur: '' });
    try {
      await envoyerRappels([{ patient_id: patient.id, type: 'message', detail: texte.trim(), canal }]);
      setTexte('');
      setEtat({ envoi: false, info: canal === 'application' ? 'Message envoyé dans l\'application du patient.' : 'Message envoyé par SMS (simulé).', erreur: '' });
      await rafraichir();
    } catch (err) { setEtat({ envoi: false, info: '', erreur: err.message }); }
  }

  return (
    <section className="message-patient">
      <h2>Message au patient</h2>
      <form onSubmit={envoyer}>
        <textarea rows={4} maxLength={600} placeholder={`Écrire à ${patient.nom.split(' ')[0]}…`} value={texte} onChange={e => setTexte(e.target.value)} />
        <div className="actions">
          <small>{canal === 'application' ? 'Reçu en direct dans son application' : 'Pas de compte : envoi par SMS (simulé)'} · {texte.length}/600</small>
          <button className="plein" disabled={!texte.trim() || etat.envoi}>{etat.envoi ? 'Envoi…' : 'Envoyer'}</button>
        </div>
      </form>
      {etat.info && <p className="succes">{etat.info}</p>}
      {etat.erreur && <p className="erreur">{etat.erreur}</p>}
      {envoyes.length > 0 && (
        <ul className="historique-messages">
          {envoyes.map(r => (
            <li key={r.id}>
              <span>{r.detail}</span>
              <small>{new Date(r.envoye_le).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })} · {r.lu_le ? 'Lu' : r.canal === 'application' ? 'Pas encore lu' : 'SMS (simulé)'}</small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
